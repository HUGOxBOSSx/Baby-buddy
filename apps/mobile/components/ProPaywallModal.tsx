import Feather from '@expo/vector-icons/Feather';
import {
  MIN_TOUCH_TARGET_PX,
  PRO_BENEFITS_MX,
  PRO_PRICING_MXN,
  formatMxnPrice,
  type BillingCycle,
} from '@baby-buddy/core';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SHOW_MONETIZATION_UI } from '../lib/distribution';
import { MascotAvatar } from './MascotAvatar';
import { useThemeContext } from './ThemeProvider';

export function ProPaywallModal() {
  const {
    palette,
    iconsLoaded,
    paywallVisible,
    paywallContextMx,
    closePaywall,
    activateProPreview,
    redeemAdminProCode,
  } = useThemeContext();
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('annual');
  const [showAdminCode, setShowAdminCode] = useState(false);
  const [adminCodeInput, setAdminCodeInput] = useState('');
  const [adminFeedback, setAdminFeedback] = useState<{
    readonly ok: boolean;
    readonly text: string;
  } | null>(null);

  if (!SHOW_MONETIZATION_UI) {
    return null;
  }

  const options = [PRO_PRICING_MXN.annual, PRO_PRICING_MXN.monthly] as const;

  return (
    <Modal
      visible={paywallVisible}
      transparent
      animationType="slide"
      onRequestClose={closePaywall}
    >
      <View
        className="flex-1 justify-end"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
      >
        <View
          className="rounded-t-3xl border-t px-4 pt-4 pb-6 gap-3.5"
          style={{
            backgroundColor: palette.bgCard,
            borderColor: palette.borderInteractive,
            maxHeight: '90%',
          }}
        >
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 flex-row items-center gap-2.5">
              <MascotAvatar variant="home" size="sm" />
              <View className="flex-1">
                <Text
                  className="text-lg font-extrabold"
                  style={{ color: palette.textPrimary }}
                >
                  Baby Buddy MX Pro
                </Text>
                <Text
                  className="text-xs"
                  style={{ color: palette.textSecondary }}
                >
                  {paywallContextMx ??
                    'Todo para acompañar a tu bebé en familia y sin anuncios.'}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={closePaywall}
              hitSlop={8}
              className="rounded-xl border items-center justify-center"
              style={{
                width: MIN_TOUCH_TARGET_PX,
                height: MIN_TOUCH_TARGET_PX,
                backgroundColor: palette.bgElevated,
                borderColor: palette.borderInteractive,
              }}
              accessibilityRole="button"
              accessibilityLabel="Cerrar ventana de Plan Pro"
            >
              {iconsLoaded ? (
                <Feather name="x" size={18} color={palette.textPrimary} />
              ) : (
                <Text className="text-sm font-bold" style={{ color: palette.textPrimary }}>
                  ✕
                </Text>
              )}
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerClassName="gap-3 pb-1"
          >
            {/* Opciones de precio MXN */}
            <View className="gap-2">
              {options.map((opt) => {
                const selected = selectedCycle === opt.cycle;
                return (
                  <Pressable
                    key={opt.cycle}
                    onPress={() => setSelectedCycle(opt.cycle)}
                    className="rounded-2xl border p-3.5 flex-row items-center justify-between gap-2"
                    style={{
                      minHeight: MIN_TOUCH_TARGET_PX,
                      backgroundColor: selected
                        ? palette.brandSurface
                        : palette.bgElevated,
                      borderColor: selected
                        ? palette.brandPrimary
                        : palette.borderInteractive,
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                  >
                    <View className="flex-1 gap-0.5">
                      <View className="flex-row items-center gap-2">
                        <Text
                          className="text-sm font-bold"
                          style={{ color: palette.textPrimary }}
                        >
                          Plan {opt.labelMx}
                        </Text>
                        {opt.badgeMx ? (
                          <View
                            className="rounded-full px-2 py-0.5"
                            style={{ backgroundColor: palette.brandPrimary }}
                          >
                            <Text
                              className="text-[10px] font-bold"
                              style={{ color: palette.onBrandPrimary }}
                            >
                              {opt.badgeMx}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        className="text-xs"
                        style={{ color: palette.textSecondary }}
                      >
                        {opt.cycle === 'annual'
                          ? `Equivalente a ${formatMxnPrice(opt.equivalentMonthlyMxn)}/mes`
                          : 'Cancela cuando quieras desde Google Play'}
                      </Text>
                    </View>
                    <View className="items-end">
                      <Text
                        className="text-base font-extrabold"
                        style={{ color: palette.brandText }}
                      >
                        {formatMxnPrice(opt.priceMxn)}
                      </Text>
                      <Text
                        className="text-[10px]"
                        style={{ color: palette.textMuted }}
                      >
                        {opt.cycle === 'annual' ? 'al año' : 'al mes'}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* Beneficios incluidos */}
            <View
              className="rounded-2xl border p-3.5 gap-2"
              style={{
                backgroundColor: palette.bgElevated,
                borderColor: palette.borderInteractive,
              }}
            >
              <Text
                className="text-xs font-bold uppercase"
                style={{ color: palette.brandText }}
              >
                Incluye en Plan Pro
              </Text>
              {PRO_BENEFITS_MX.map((benefit) => (
                <View key={benefit} className="flex-row items-start gap-2">
                  <Text
                    className="text-xs font-bold"
                    style={{ color: palette.brandText }}
                  >
                    ✓
                  </Text>
                  <Text
                    className="flex-1 text-xs leading-5"
                    style={{ color: palette.textPrimary }}
                  >
                    {benefit}
                  </Text>
                </View>
              ))}
            </View>

            {/* Compromiso siempre gratis */}
            <View
              className="rounded-xl border px-3 py-2.5"
              style={{
                backgroundColor: palette.bgPrimary,
                borderColor: palette.borderInteractive,
              }}
            >
              <Text
                className="text-[11px] leading-4"
                style={{ color: palette.textSecondary }}
              >
                Siempre gratis: Registro diario, ¿Es normal?, Ropa y Clima, Salud y Urgencias 911.
              </Text>
            </View>

            {/* Código de invitado / admin */}
            <View className="gap-2">
              <Pressable
                onPress={() => {
                  setShowAdminCode((prev) => !prev);
                  setAdminFeedback(null);
                }}
                className="self-center py-1 px-2"
                accessibilityRole="button"
              >
                <Text
                  className="text-xs font-semibold underline"
                  style={{ color: palette.brandText }}
                >
                  {showAdminCode
                    ? 'Ocultar código de invitado / admin'
                    : '¿Tienes un código de invitado / admin?'}
                </Text>
              </Pressable>

              {showAdminCode ? (
                <View className="gap-2">
                  <View className="flex-row gap-2">
                    <TextInput
                      value={adminCodeInput}
                      onChangeText={setAdminCodeInput}
                      placeholder="Ej. BBMX-FAMILIA-PRO"
                      placeholderTextColor={palette.textMuted}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      className="flex-1 rounded-xl border px-3 py-2 text-xs"
                      style={{
                        minHeight: MIN_TOUCH_TARGET_PX,
                        backgroundColor: palette.bgElevated,
                        borderColor: palette.borderInteractive,
                        color: palette.textPrimary,
                      }}
                    />
                    <Pressable
                      onPress={() => {
                        const res = redeemAdminProCode(adminCodeInput);
                        setAdminFeedback({ ok: res.ok, text: res.messageMx });
                        if (res.ok) {
                          setAdminCodeInput('');
                          setShowAdminCode(false);
                        }
                      }}
                      className="rounded-xl px-4 py-2 items-center justify-center"
                      style={{
                        minHeight: MIN_TOUCH_TARGET_PX,
                        backgroundColor: palette.brandPrimary,
                      }}
                    >
                      <Text
                        className="text-xs font-bold"
                        style={{ color: palette.onBrandPrimary }}
                      >
                        Canjear
                      </Text>
                    </Pressable>
                  </View>
                  {adminFeedback ? (
                    <Text
                      className="text-xs font-semibold"
                      style={{
                        color: adminFeedback.ok
                          ? palette.brandText
                          : palette.alertRedText,
                      }}
                    >
                      {adminFeedback.text}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          </ScrollView>

          <View className="gap-2 pt-1">
            <Pressable
              onPress={() => activateProPreview(selectedCycle)}
              className="rounded-2xl px-4 py-3 items-center justify-center"
              style={{
                minHeight: MIN_TOUCH_TARGET_PX,
                backgroundColor: palette.brandPrimary,
              }}
              accessibilityRole="button"
            >
              <Text
                className="text-sm font-extrabold"
                style={{ color: palette.onBrandPrimary }}
              >
                Activar Plan Pro · {formatMxnPrice(PRO_PRICING_MXN[selectedCycle].priceMxn)}{' '}
                (prueba beta)
              </Text>
            </Pressable>

            <Pressable
              onPress={closePaywall}
              className="rounded-2xl border px-4 py-2.5 items-center justify-center"
              style={{
                minHeight: MIN_TOUCH_TARGET_PX,
                backgroundColor: palette.bgElevated,
                borderColor: palette.borderInteractive,
              }}
              accessibilityRole="button"
            >
              <Text
                className="text-xs font-bold"
                style={{ color: palette.textSecondary }}
              >
                Seguir con plan gratuito
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
