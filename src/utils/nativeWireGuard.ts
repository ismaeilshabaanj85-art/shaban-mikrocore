import { Capacitor, registerPlugin } from '@capacitor/core';

export interface WireGuardConnectOptions {
  privateKey?: string;
  address: string;
  serverPublicKey: string;
  endpoint: string;
  allowedIps: string;
  dns?: string;
}

export interface WireGuardTunnelResult {
  connected: boolean;
  state?: string;
  address?: string;
  endpoint?: string;
  allowedIps?: string;
  privateKey?: string;
  publicKey?: string;
}

export interface WireGuardVpnPlugin {
  connect(options: WireGuardConnectOptions): Promise<WireGuardTunnelResult>;
  disconnect(): Promise<WireGuardTunnelResult>;
  getState(): Promise<{ connected: boolean; state?: string }>;
  generateKeyPair(): Promise<{ privateKey: string; publicKey: string }>;
}

export const WireGuardVpn = registerPlugin<WireGuardVpnPlugin>('WireGuardVpn');

export function isNativeCapacitorAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function connectNativeWireGuard(
  options: WireGuardConnectOptions
): Promise<WireGuardTunnelResult> {
  return WireGuardVpn.connect(options);
}

export async function disconnectNativeWireGuard(): Promise<WireGuardTunnelResult> {
  return WireGuardVpn.disconnect();
}

export async function getNativeWireGuardState(): Promise<{ connected: boolean; state?: string }> {
  return WireGuardVpn.getState();
}

export async function generateNativeWireGuardKeyPair(): Promise<{
  privateKey: string;
  publicKey: string;
}> {
  return WireGuardVpn.generateKeyPair();
}
