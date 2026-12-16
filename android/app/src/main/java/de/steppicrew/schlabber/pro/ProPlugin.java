package de.steppicrew.schlabber.pro;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.util.Log;
import android.webkit.WebView;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.List;

/**
 * Schlabber Pro: one non-consumable Play product ("pro", created in Play by
 * werkzeug/play-products.mjs) that unlocks the exports and every later Pro
 * feature. Play keeps the purchase with the user's Google account, so a new
 * phone gets it back by asking Play (status), not from a backup.
 *
 * Billing talks to the Play Store app over IPC, not to the network: the app
 * still has no INTERNET permission. A purchase is acknowledged as soon as Play
 * reports it paid (else Play refunds it after three days).
 *
 * Also prints: print() hands the page (its print layout, see Report.tsx) to
 * Android's print dialog, where "Save as PDF" makes the PDF report.
 */
@CapacitorPlugin(name = "Pro")
public class ProPlugin extends Plugin {

    private static final String TAG = "Pro";
    /** Must match PRODUCT in src/pro.ts and werkzeug/play-products.mjs. */
    private static final String PRODUCT = "pro";
    private static final String DEMO_PREFS = "pro-demo";

    private BillingClient client;
    private ProductDetails details;
    private PluginCall pendingBuy;

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext().getApplicationContext())
            .setListener(this::onPurchasesUpdated)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    /**
     * Debug builds (the .debug app beside the Play version) have no product in
     * Play: they sell a demo Pro for a demo price, kept in their own prefs, so
     * the whole flow can be tested. Release builds are never debuggable.
     */
    private boolean demo() {
        return (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    private SharedPreferences demoPrefs() {
        return getContext().getSharedPreferences(DEMO_PREFS, Context.MODE_PRIVATE);
    }

    /** {available, owned, pending, price}: available = Play Billing answered and knows the product. */
    @PluginMethod
    public void status(PluginCall call) {
        withClient(() -> queryAll(call), () -> resolveStatus(call, false, false));
    }

    @PluginMethod
    public void buy(PluginCall call) {
        if (demo() && details == null) {
            demoPrefs().edit().putBoolean("owned", true).apply();
            call.resolve(new JSObject().put("status", "purchased"));
            return;
        }
        if (details == null) {
            call.reject("Product not loaded");
            return;
        }
        synchronized (this) {
            if (pendingBuy != null) {
                call.reject("A purchase is already in progress");
                return;
            }
            pendingBuy = call;
        }
        BillingFlowParams.ProductDetailsParams.Builder item =
            BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details);
        ProductDetails.OneTimePurchaseOfferDetails offer = details.getOneTimePurchaseOfferDetails();
        if (offer != null && offer.getOfferToken() != null) item.setOfferToken(offer.getOfferToken());
        BillingFlowParams params = BillingFlowParams.newBuilder().setProductDetailsParamsList(List.of(item.build())).build();
        getActivity().runOnUiThread(() -> {
            BillingResult result = client.launchBillingFlow(getActivity(), params);
            if (result.getResponseCode() != BillingClient.BillingResponseCode.OK) finishBuy(statusFor(result.getResponseCode()));
        });
    }

    /** Opens Android's print dialog for the page; "Save as PDF" there makes the report file. */
    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "Schlabber");
        getActivity().runOnUiThread(() -> {
            try {
                WebView web = getBridge().getWebView();
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                PrintDocumentAdapter adapter = web.createPrintDocumentAdapter(name);
                PrintAttributes attrs = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
                pm.print(name, adapter, attrs);
                call.resolve();
            } catch (Exception e) {
                Log.w(TAG, "print failed", e);
                call.reject("print failed: " + e.getMessage());
            }
        });
    }

    private void withClient(Runnable ready, Runnable unavailable) {
        if (client.isReady()) {
            ready.run();
            return;
        }
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) ready.run();
                else {
                    Log.i(TAG, "Billing unavailable: " + result.getResponseCode());
                    unavailable.run();
                }
            }

            @Override
            public void onBillingServiceDisconnected() {}
        });
    }

    /** Product details, then the purchases: owned (acknowledging it if needed) or pending. */
    private void queryAll(PluginCall call) {
        QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(PRODUCT).setProductType(BillingClient.ProductType.INAPP).build();
        client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(List.of(product)).build(), (r, response) -> {
            if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                for (ProductDetails d : response.getProductDetailsList()) if (PRODUCT.equals(d.getProductId())) details = d;
            }
            client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(), (pr, purchases) -> {
                boolean owned = false, pending = false;
                if (pr.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    for (Purchase p : purchases) {
                        if (!p.getProducts().contains(PRODUCT)) continue;
                        if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                            owned = true;
                            acknowledge(p);
                        } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) pending = true;
                    }
                }
                resolveStatus(call, owned, pending);
            });
        });
    }

    private void resolveStatus(PluginCall call, boolean owned, boolean pending) {
        ProductDetails.OneTimePurchaseOfferDetails offer = details == null ? null : details.getOneTimePurchaseOfferDetails();
        JSObject out = new JSObject();
        boolean demoMode = demo() && offer == null;
        out.put("available", offer != null || demoMode);
        out.put("owned", owned || (demoMode && demoPrefs().getBoolean("owned", false)));
        out.put("pending", pending);
        out.put("price", offer != null ? offer.getFormattedPrice() : demoMode ? "1,99 € (Demo)" : null);
        call.resolve(out);
    }

    private void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        int code = result.getResponseCode();
        if (code != BillingClient.BillingResponseCode.OK || purchases == null) {
            finishBuy(statusFor(code));
            return;
        }
        String status = "error";
        for (Purchase p : purchases) {
            if (!p.getProducts().contains(PRODUCT)) continue;
            if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                acknowledge(p);
                status = "purchased";
            } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING && !status.equals("purchased")) {
                status = "pending";   // cash or bank transfer: Play confirms later, status() then reports it owned
            }
        }
        finishBuy(status);
    }

    private void acknowledge(Purchase p) {
        if (p.isAcknowledged()) return;
        client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), r -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) Log.w(TAG, "Acknowledge failed: " + r.getResponseCode());   // retried on the next status()
        });
    }

    private static String statusFor(int code) {
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) return "cancelled";
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) return "purchased";
        return "error";
    }

    private void finishBuy(String status) {
        PluginCall call;
        synchronized (this) {
            call = pendingBuy;
            pendingBuy = null;
        }
        if (call != null) call.resolve(new JSObject().put("status", status));
    }
}
