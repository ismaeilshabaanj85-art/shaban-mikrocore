package com.shaban.mikrocore;

import android.app.Activity;
import android.content.Intent;
import android.net.VpnService;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.wireguard.android.backend.GoBackend;
import com.wireguard.android.backend.Tunnel;
import com.wireguard.config.Config;
import com.wireguard.crypto.KeyPair;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "WireGuardVpn")
public class WireGuardVpnPlugin extends Plugin {

    private static final String TUNNEL_NAME = "MikroCoreWG";
    private static final String DEFAULT_SERVER_PUBLIC_KEY = "PCc4kmHhuN3geEvc3n9dQOPnF1+dvp+BP06kvYwOinI=";
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private GoBackend backend;

    private final Tunnel tunnel = new Tunnel() {
        @Override
        public String getName() {
            return TUNNEL_NAME;
        }

        @Override
        public void onStateChange(State newState) {
            JSObject event = new JSObject();
            event.put("connected", newState == State.UP);
            event.put("state", newState.name());
            notifyListeners("vpnStateChange", event);
        }
    };

    private synchronized GoBackend getBackend() {
        if (backend == null) {
            backend = new GoBackend(getContext().getApplicationContext());
        }
        return backend;
    }

    @PluginMethod
    public void generateKeyPair(PluginCall call) {
        try {
            KeyPair kp = new KeyPair();
            JSObject ret = new JSObject();
            ret.put("privateKey", kp.getPrivateKey().toBase64());
            ret.put("publicKey", kp.getPublicKey().toBase64());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to generate WireGuard keypair: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void getState(PluginCall call) {
        executor.execute(() -> {
            try {
                Tunnel.State state = getBackend().getState(tunnel);
                JSObject ret = new JSObject();
                ret.put("connected", state == Tunnel.State.UP);
                ret.put("state", state.name());
                call.resolve(ret);
            } catch (Exception e) {
                JSObject ret = new JSObject();
                ret.put("connected", false);
                ret.put("state", "DOWN");
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void connect(PluginCall call) {
        Intent prepareIntent = VpnService.prepare(getContext());
        if (prepareIntent != null) {
            startActivityForResult(call, prepareIntent, "handleVpnPermissionResult");
            return;
        }

        startTunnelAsync(call);
    }

    @ActivityCallback
    private void handleVpnPermissionResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        if (result.getResultCode() == Activity.RESULT_OK) {
            startTunnelAsync(call);
        } else {
            call.reject("Android VPN permission was denied by user");
        }
    }

    private void startTunnelAsync(PluginCall call) {
        String privateKey = call.getString("privateKey", "").trim();
        String address = call.getString("address", "10.201.1.2/32").trim();
        String rawServerPublicKey = call.getString("serverPublicKey", "");
        String serverPublicKey = (rawServerPublicKey == null || rawServerPublicKey.trim().isEmpty())
            ? DEFAULT_SERVER_PUBLIC_KEY
            : rawServerPublicKey.trim();
        String endpoint = call.getString("endpoint", "204.152.220.44:51820").trim();
        String allowedIps = call.getString("allowedIps", "192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12").trim();
        String dns = call.getString("dns", "1.1.1.1").trim();

        executor.execute(() -> {
            try {
                String resolvedPrivateKey = privateKey;
                if (resolvedPrivateKey.isEmpty()) {
                    KeyPair kp = new KeyPair();
                    resolvedPrivateKey = kp.getPrivateKey().toBase64();
                }

                StringBuilder conf = new StringBuilder();
                conf.append("[Interface]\n");
                conf.append("PrivateKey = ").append(resolvedPrivateKey).append("\n");
                conf.append("Address = ").append(address).append("\n");
                if (!dns.isEmpty()) {
                    conf.append("DNS = ").append(dns).append("\n");
                }
                conf.append("\n[Peer]\n");
                conf.append("PublicKey = ").append(serverPublicKey).append("\n");
                conf.append("Endpoint = ").append(endpoint).append("\n");
                conf.append("AllowedIPs = ").append(allowedIps).append("\n");
                conf.append("PersistentKeepalive = 25\n");

                Config parsed = Config.parse(
                    new ByteArrayInputStream(conf.toString().getBytes(StandardCharsets.UTF_8))
                );
                String derivedPublicKey = parsed.getInterface().getKeyPair().getPublicKey().toBase64();
                Tunnel.State nextState = getBackend().setState(tunnel, Tunnel.State.UP, parsed);

                JSObject ret = new JSObject();
                ret.put("connected", nextState == Tunnel.State.UP);
                ret.put("state", nextState.name());
                ret.put("address", address);
                ret.put("endpoint", endpoint);
                ret.put("allowedIps", allowedIps);
                ret.put("serverPublicKey", serverPublicKey);
                ret.put("privateKey", resolvedPrivateKey);
                ret.put("publicKey", derivedPublicKey);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("WireGuard tunnel connect failed: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        executor.execute(() -> {
            try {
                Tunnel.State nextState = getBackend().setState(tunnel, Tunnel.State.DOWN, null);
                JSObject ret = new JSObject();
                ret.put("connected", nextState == Tunnel.State.UP);
                ret.put("state", nextState.name());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("WireGuard tunnel disconnect failed: " + e.getMessage(), e);
            }
        });
    }
}
