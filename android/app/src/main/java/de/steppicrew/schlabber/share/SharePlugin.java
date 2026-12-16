package de.steppicrew.schlabber.share;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * Hands a file or a message to Android's share menu (Signal, WhatsApp, Drive, e-mail …). The WebView has no Web
 * Share API, and a download link does nothing there. The file goes to the app's cache, where the
 * FileProvider (res/xml/file_paths.xml) lends it to the chosen app; the previous one is replaced.
 */
@CapacitorPlugin(name = "Share")
public class SharePlugin extends Plugin {

    /** {name, type, data (base64), title, text}: text goes along as the message (Signal, WhatsApp show it). */
    @PluginMethod
    public void file(PluginCall call) {
        String name = call.getString("name", "schlabber");
        String type = call.getString("type", "application/octet-stream");
        String data = call.getString("data", "");
        // only a plain file name: no way out of the share folder
        if (!name.matches("[\\p{L}\\p{N} ._()-]{1,80}") || name.startsWith(".")) {
            call.reject("name");
            return;
        }
        File dir = new File(getContext().getCacheDir(), "share");
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        if (!dir.isDirectory() && !dir.mkdirs()) {
            call.reject("cache");
            return;
        }
        File file = new File(dir, name);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(Base64.decode(data, Base64.DEFAULT));
        } catch (IOException | IllegalArgumentException e) {
            call.reject("write");
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
        Intent send = new Intent(Intent.ACTION_SEND)
            .setType(type)
            .putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        String text = call.getString("text", "");
        if (!text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
        send.setClipData(ClipData.newRawUri(name, uri));   // lets the chooser show a preview
        Intent chooser = Intent.createChooser(send, call.getString("title", ""));
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getActivity().startActivity(chooser);
        call.resolve();
    }

    /** Shares a message, e.g. a link: {text, title}. */
    @PluginMethod
    public void text(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
        getActivity().startActivity(Intent.createChooser(send, call.getString("title", "")));
        call.resolve();
    }
}
