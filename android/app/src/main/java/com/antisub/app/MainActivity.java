package com.antisub.app;

import android.graphics.Color;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        int background = Color.rgb(14, 17, 24);

        // Тёмный фон окна и WebView до первой отрисовки страницы — без белой вспышки.
        getWindow().getDecorView().setBackgroundColor(background);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(background);
        }
    }
}
