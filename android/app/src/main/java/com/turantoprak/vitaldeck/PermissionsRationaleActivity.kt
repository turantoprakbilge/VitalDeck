package com.turantoprak.vitaldeck

import android.graphics.Color
import android.os.Bundle
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class PermissionsRationaleActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val pad = (24 * resources.displayMetrics.density).toInt()
        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#F2EEE4"))
        }
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad * 2, pad, pad)
        }

        val title = TextView(this).apply {
            text = "VitalDeck — Sağlık Verisi Gizliliği"
            textSize = 22f
            setTextColor(Color.parseColor("#151412"))
        }
        val body = TextView(this).apply {
            text = "\nVitalDeck, Oppo Watch X3 / OHealth tarafından Android Health Connect'e aktarılan uyku, kalp atım hızı, HRV (RMSSD), SpO₂, solunum, cilt sıcaklığı, adım, kalori, antrenman, VO₂max ve vücut ölçümlerini yalnızca cihazında (yerel) bilimsel analiz amacıyla okur.\n\n• Hiçbir reklam, izleyici veya üçüncü taraf sunucu yoktur.\n• Verilerin yalnızca sen açıkça kendi masaüstü uygulamana gönderirsen yerel Wi-Fi/Tailscale ağına aktarılır.\n• Tüm izinleri istediğin zaman Health Connect ayarlarından iptal edebilirsin.\n\nPolitika: https://turantoprakbilge.github.io/DeckApps/privacy/vitaldeck.html\n"
            textSize = 15f
            setTextColor(Color.parseColor("#3A3731"))
        }
        val closeBtn = Button(this).apply {
            text = "Anladım / Kapat"
            setBackgroundColor(Color.parseColor("#FF4D1C"))
            setTextColor(Color.WHITE)
            setOnClickListener { finish() }
        }

        box.addView(title)
        box.addView(body)
        box.addView(closeBtn)
        scroll.addView(box)
        setContentView(scroll)
    }
}
