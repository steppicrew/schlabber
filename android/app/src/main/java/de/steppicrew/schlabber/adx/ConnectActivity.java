package de.steppicrew.schlabber.adx;

import android.app.Activity;
import android.os.Bundle;
import android.util.TypedValue;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import de.steppicrew.adx.AdxStreamDecision;
import de.steppicrew.adx.AdxStreamProposal;
import de.steppicrew.adx.AdxSub;
import de.steppicrew.adx.receiver.AdxConnectSession;
import de.steppicrew.adx.receiver.AdxStreamGrant;

/**
 * The approval screen another app opens to send drinks to Schlabber (ADX
 * CONNECT). Per proposed stream the user allows or declines it. Which
 * Schlabber drink and amount a sender's drink counts as is set later in
 * Schlabber's settings, where defaults are already filled in.
 */
public class ConnectActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        AdxConnectSession session = AdxConnectSession.from(this);
        if (session == null) return;
        setFinishOnTouchOutside(false);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(24);
        box.setPadding(pad, pad, pad, dp(12));

        String label = session.getSenderLabel();
        box.addView(text("Getränke von " + label + " empfangen?", 20, true));
        box.addView(text(label + " möchte diese Getränke in Schlabber eintragen. Es kann nur seine eigenen "
            + "Einträge anlegen, ändern und löschen und nichts aus Schlabber lesen. Trennen kannst du es "
            + "jederzeit in Schlabber unter Einstellungen → Andere Apps.", 15, false));

        Map<String, CheckBox> boxes = new LinkedHashMap<>();
        for (AdxStreamProposal stream : session.getRequest().getStreams()) {
            CheckBox cb = new CheckBox(this);
            cb.setText(describe(stream));
            cb.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
            AdxStreamGrant before = session.getExisting() == null ? null
                : session.getExisting().getStreams().get(stream.getKey());
            cb.setChecked(before == null || before.getDecision() == AdxStreamDecision.ACCEPTED);
            cb.setPadding(0, dp(6), 0, dp(6));
            box.addView(cb);
            boxes.put(stream.getKey(), cb);
        }

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        buttons.setPadding(0, dp(16), 0, 0);
        Button cancel = new Button(this, null, android.R.attr.borderlessButtonStyle);
        cancel.setText("Abbrechen");
        cancel.setOnClickListener(v -> session.cancel());
        Button allow = new Button(this, null, android.R.attr.borderlessButtonStyle);
        allow.setText("Erlauben");
        allow.setOnClickListener(v -> {
            Map<String, AdxStreamGrant> grants = new LinkedHashMap<>();
            for (AdxStreamProposal stream : session.getRequest().getStreams()) {
                CheckBox cb = boxes.get(stream.getKey());
                boolean ok = cb != null && cb.isChecked();
                grants.put(stream.getKey(), new AdxStreamGrant(stream,
                    ok ? AdxStreamDecision.ACCEPTED : AdxStreamDecision.DECLINED, null));
            }
            session.approve(grants);
        });
        LinearLayout.LayoutParams grow = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        buttons.addView(cancel, grow);
        buttons.addView(allow, new LinearLayout.LayoutParams(grow));
        box.addView(buttons);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        setContentView(scroll);
    }

    /** "Beer: Beer, Small beer" — the stream's name and the drinks the sender listed for it. */
    private static String describe(AdxStreamProposal stream) {
        List<String> names = new ArrayList<>();
        for (AdxSub sub : stream.getSubs()) {
            names.add(sub.getLabel() != null && !sub.getLabel().isEmpty() ? sub.getLabel() : sub.getKey());
            if (names.size() == 6) break;
        }
        String more = stream.getSubs().size() > names.size() ? ", …" : "";
        return names.isEmpty() ? stream.getName() : stream.getName() + ": " + String.join(", ", names) + more;
    }

    private TextView text(String value, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        if (bold) t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        t.setPadding(0, 0, 0, dp(12));
        return t;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
