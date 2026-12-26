package com.turantoprak.vitaldeck

import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.text.util.Linkify
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.util.Locale

class PermissionsRationaleActivity : AppCompatActivity() {
    @Suppress("DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val isLight = getSharedPreferences(MainActivity.CHROME_PREFS, MODE_PRIVATE)
            .getBoolean(MainActivity.PREF_IS_LIGHT, false)

        val bg = Color.parseColor(if (isLight) "#F1F4F9" else "#080C12")
        val surface = Color.parseColor(if (isLight) "#FFFFFF" else "#101620")
        val bulletsBg = Color.parseColor(if (isLight) "#F4F7FB" else "#161E2B")
        val border = Color.parseColor(if (isLight) "#CBD5E1" else "#243247")
        val ink = Color.parseColor(if (isLight) "#0B1220" else "#F8FAFC")
        val ink2 = Color.parseColor(if (isLight) "#334155" else "#CBD5E1")
        val inkMuted = Color.parseColor(if (isLight) "#4E5D70" else "#94A3B8")
        val accent = Color.parseColor(if (isLight) "#0369A1" else "#38BDF8")
        val accentInk = Color.parseColor(if (isLight) "#FFFFFF" else "#06131E")
        val emerald = Color.parseColor(if (isLight) "#047857" else "#34D399")
        val rippleColor = Color.parseColor(if (isLight) "#33FFFFFF" else "#3306131E")

        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.decorView.setBackgroundColor(bg)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            window.statusBarColor = bg
            window.navigationBarColor = bg
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
        }
        WindowCompat.getInsetsController(window, window.decorView)?.apply {
            isAppearanceLightStatusBars = isLight
            isAppearanceLightNavigationBars = isLight
        }

        val d = resources.displayMetrics.density
        val px = { dp: Int -> (dp * d).toInt() }

        val scroll = ScrollView(this).apply {
            setBackgroundColor(bg)
            isFillViewport = true
            overScrollMode = View.OVER_SCROLL_NEVER
        }

        val outer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(px(20), px(28), px(20), px(28))
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(px(22), px(24), px(22), px(22))
            background = GradientDrawable().apply {
                setColor(surface)
                cornerRadius = px(20).toFloat()
                setStroke(px(1), border)
            }
        }

        val isTr = Locale.getDefault().language.equals("tr", ignoreCase = true)

        val badge = TextView(this).apply {
            text = if (isTr) "HEALTH CONNECT • YEREL GİZLİLİK" else "HEALTH CONNECT • ON-DEVICE PRIVACY"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            letterSpacing = 0.08f
            setTextColor(emerald)
            setPadding(0, 0, 0, px(8))
        }

        val title = TextView(this).apply {
            text = if (isTr) "VitalDeck Sağlık Verisi Gizliliği" else "VitalDeck Health Data Privacy"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            setTextColor(ink)
            setPadding(0, 0, 0, px(12))
        }

        val body = TextView(this).apply {
            text = if (isTr) {
                "VitalDeck, Oppo Watch X3 / OHealth tarafından Android Health Connect'e aktarılan uyku, kalp atım hızı, HRV (RMSSD), SpO₂, solunum, cilt sıcaklığı, adım, kalori, antrenman, VO₂max ve vücut ölçümlerini yalnızca cihazında bilimsel analiz amacıyla okur."
            } else {
                "VitalDeck reads sleep, heart rate, HRV (RMSSD), SpO₂, respiratory rate, skin temperature, steps, calories, workouts, VO₂max, and body metrics from Android Health Connect solely on your device for personal trend analytics."
            }
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f)
            setLineSpacing(px(5).toFloat(), 1f)
            setTextColor(ink2)
            setPadding(0, 0, 0, px(16))
        }

        val bullets = if (isTr) {
            listOf(
                "Reklam, izleyici veya üçüncü taraf veri sunucusu yoktur.",
                "Veriler yalnızca açıkça masaüstü uygulamana gönderirsen yerel Wi-Fi veya Tailscale ağına aktarılır.",
                "Tüm izinleri istediğin zaman Android Health Connect ayarlarından iptal edebilirsin."
            )
        } else {
            listOf(
                "No ads, trackers, or third-party cloud data servers.",
                "Data leaves your phone only if you explicitly push it to your own desktop app over local Wi-Fi or Tailscale.",
                "You can revoke any permission at any time in Android Health Connect settings."
            )
        }
        val bulletsBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(px(14), px(14), px(14), px(10))
            background = GradientDrawable().apply {
                setColor(bulletsBg)
                cornerRadius = px(14).toFloat()
            }
        }
        bullets.forEach { line ->
            bulletsBox.addView(TextView(this).apply {
                text = "•  $line"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
                setLineSpacing(px(4).toFloat(), 1f)
                setTextColor(ink2)
                setPadding(0, 0, 0, px(8))
            })
        }

        val policy = TextView(this).apply {
            text = (if (isTr) "Gizlilik politikası:\n" else "Privacy policy:\n") +
                "https://turantoprakbilge.github.io/DeckApps/privacy/vitaldeck.html"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            setLineSpacing(px(3).toFloat(), 1f)
            setTextColor(inkMuted)
            setLinkTextColor(accent)
            setPadding(0, px(14), 0, px(20))
            Linkify.addLinks(this, Linkify.WEB_URLS)
            linksClickable = true
        }

        val closeShape = GradientDrawable().apply {
            setColor(accent)
            cornerRadius = px(12).toFloat()
        }
        val closeBtn = Button(this).apply {
            text = if (isTr) "Anladım / Kapat" else "Got It / Close"
            isAllCaps = false
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            setTextColor(accentInk)
            minHeight = px(48)
            background = RippleDrawable(
                ColorStateList.valueOf(rippleColor),
                closeShape,
                null
            )
            setOnClickListener { finish() }
        }

        card.addView(badge)
        card.addView(title)
        card.addView(body)
        card.addView(bulletsBox)
        card.addView(policy)
        card.addView(closeBtn)
        outer.addView(card)
        scroll.addView(outer)
        setContentView(scroll)

        ViewCompat.setOnApplyWindowInsetsListener(scroll) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        ViewCompat.requestApplyInsets(scroll)
    }
}
