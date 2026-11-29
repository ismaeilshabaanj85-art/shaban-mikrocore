package com.shaban.mikrocore;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WireGuardVpnPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
