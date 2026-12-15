package de.steppicrew.schlabber.health

import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.HydrationRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Volume
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Duration
import java.time.Instant
import java.time.ZoneId

/**
 * Writes the owner's drinks to Health Connect as hydration, only after they switched it on and
 * granted the write permission there. Each entry is one HydrationRecord whose clientRecordId is
 * the entry id and whose clientRecordVersion is its revision, so Health Connect itself replaces
 * an older version and ignores a repeat. Never reads anything. What becomes a record is decided
 * by the page (src/health.ts).
 */
@CapacitorPlugin(name = "Health")
class HealthPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val permissions = setOf(HealthPermission.getWritePermission(HydrationRecord::class))
    private val contract = PermissionController.createRequestPermissionResultContract()

    private fun sdkStatus() = HealthConnectClient.getSdkStatus(context, PROVIDER)

    private fun available() = sdkStatus() == HealthConnectClient.SDK_AVAILABLE

    private fun client() = HealthConnectClient.getOrCreate(context)

    /**
     * {state, granted}: state is "available", "update" (Health Connect is there but too old) or
     * "missing" (not installed, or not supported on this phone); granted = write permission given.
     */
    @PluginMethod
    fun status(call: PluginCall) {
        val state = when (sdkStatus()) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
            else -> "missing"
        }
        if (state != "available") {
            call.resolve(JSObject().put("state", state).put("granted", false))
            return
        }
        scope.launch {
            val granted = runCatching { client().permissionController.getGrantedPermissions().containsAll(permissions) }
                .getOrDefault(false)
            call.resolve(JSObject().put("state", state).put("granted", granted))
        }
    }

    /** Health Connect's Play listing, to install or update it (Android 13 and older). */
    @PluginMethod
    fun openStore(call: PluginCall) {
        val uri = Uri.parse("market://details?id=$PROVIDER&url=healthconnect%3A%2F%2Fonboarding")
        val ok = runCatching { activity.startActivity(Intent(Intent.ACTION_VIEW, uri).setPackage("com.android.vending")) }.isSuccess ||
            runCatching { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$PROVIDER"))) }.isSuccess
        if (ok) call.resolve() else call.reject("no store")
    }

    /** Opens Health Connect's permission screen; resolves with {granted}. */
    @PluginMethod
    fun requestPermission(call: PluginCall) {
        if (!available()) {
            call.reject("Health Connect is not available")
            return
        }
        startActivityForResult(call, contract.createIntent(context, permissions), "permissionResult")
    }

    @ActivityCallback
    private fun permissionResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val granted = contract.parseResult(result.resultCode, result.data).containsAll(permissions)
        call.resolve(JSObject().put("granted", granted))
    }

    /** Health Connect's screen for its data and app permissions: grant, revoke, delete what Schlabber wrote. */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        val ok = runCatching { activity.startActivity(HealthConnectClient.getHealthConnectManageDataIntent(context, PROVIDER)) }.isSuccess ||
            runCatching { activity.startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)) }.isSuccess
        if (ok) call.resolve() else call.reject("Health Connect settings not available")
    }

    /**
     * {records: [{id, rev, at (epoch ms), ml}], delete: [id]} → {written, deleted}. Rejects as a
     * whole on failure (code "permission" when the write permission is gone), so the page keeps
     * everything for the next try.
     */
    @PluginMethod
    fun write(call: PluginCall) {
        val records = call.getArray("records")?.toList<Any>()?.mapNotNull { it as? org.json.JSONObject }.orEmpty()
        val deletes = call.getArray("delete")?.toList<String>().orEmpty()
        scope.launch {
            try {
                val zone = ZoneId.systemDefault()
                val list = records.map { r ->
                    val start = Instant.ofEpochMilli(r.getLong("at"))
                    val end = start.plus(Duration.ofMinutes(1))
                    HydrationRecord(
                        startTime = start,
                        startZoneOffset = zone.rules.getOffset(start),
                        endTime = end,
                        endZoneOffset = zone.rules.getOffset(end),
                        volume = Volume.milliliters(r.getDouble("ml")),
                        metadata = Metadata.manualEntry(clientRecordId = r.getString("id"), clientRecordVersion = r.getLong("rev")),
                    )
                }
                if (list.isNotEmpty()) client().insertRecords(list)
                if (deletes.isNotEmpty()) {
                    client().deleteRecords(HydrationRecord::class, recordIdsList = emptyList(), clientRecordIdsList = deletes)
                }
                call.resolve(JSObject().put("written", list.size).put("deleted", deletes.size))
            } catch (e: SecurityException) {
                // The permission was revoked in Health Connect: the page shows a hint and keeps the queue.
                call.reject("permission revoked", "permission")
            } catch (e: Exception) {
                // Ids and counts only, never amounts.
                Log.w(TAG, "Health Connect write failed (${records.size} records, ${deletes.size} deletes)", e)
                call.reject("write failed: ${e.message}")
            }
        }
    }

    private companion object {
        const val TAG = "Schlabber"
        const val PROVIDER = "com.google.android.apps.healthdata"
    }
}
