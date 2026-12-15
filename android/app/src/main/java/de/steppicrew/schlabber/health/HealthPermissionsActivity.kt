package de.steppicrew.schlabber.health

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import de.steppicrew.schlabber.R

/**
 * Health Connect links here to show why Schlabber asks to write hydration: the privacy policy,
 * which says what is written and when. Opens it in the browser and closes.
 */
class HealthPermissionsActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.privacy_url)))) }
        finish()
    }
}
