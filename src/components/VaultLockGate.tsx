import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { UI_COLORS } from '../constants/studioTheme';
import { useStudio } from '../context/StudioContext';

export const VaultLockGate: React.FC = () => {
  const { isVaultLocked, unlockVault, projects } = useStudio();
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isVaultLocked) {
    return null;
  }

  const handleUnlock = async () => {
    if (!passphrase.trim()) {
      setError('Enter your vault passphrase');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await unlockVault(passphrase);
      setPassphrase('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock vault');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <View style={styles.badge}>
          <Feather name="lock" size={22} color={UI_COLORS.teal} />
        </View>
        <Text style={styles.title}>Encrypted Artist Vault</Text>
        <Text style={styles.subtitle}>
          {projects.length} local artwork{projects.length === 1 ? '' : 's'} sealed with AES-256-GCM.
          Your passphrase never leaves this device.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Enter Vault Passphrase"
          placeholderTextColor={UI_COLORS.textMuted}
          secureTextEntry
          value={passphrase}
          onChangeText={(t) => {
            setPassphrase(t);
            setError(null);
          }}
          onSubmitEditing={handleUnlock}
          autoFocus
        />

        {error && <Text style={styles.errorText}>{error}</Text>}

        <TouchableOpacity
          style={[styles.unlockBtn, busy && styles.disabled]}
          disabled={busy}
          onPress={handleUnlock}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <>
              <Feather name="unlock" size={16} color="#FFFFFF" />
              <Text style={styles.unlockText}>Unlock Studio Locally</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(7, 9, 14, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 100,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: UI_COLORS.surface,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 18,
    padding: 24,
    gap: 14,
    alignItems: 'center',
  },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: UI_COLORS.tealSoft,
    borderWidth: 1,
    borderColor: 'rgba(20, 184, 166, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: UI_COLORS.text,
  },
  subtitle: {
    fontSize: 13,
    color: UI_COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  input: {
    width: '100%',
    backgroundColor: UI_COLORS.bg,
    color: UI_COLORS.text,
    borderWidth: 1,
    borderColor: UI_COLORS.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '700',
  },
  unlockBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: UI_COLORS.accent,
    borderRadius: 10,
    paddingVertical: 12,
  },
  unlockText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  disabled: {
    opacity: 0.6,
  },
});
