import Feather from '@expo/vector-icons/Feather';
import {
  MIN_TOUCH_TARGET_PX,
  PRO_BENEFIT_DETAILS_MX,
  PRO_PRICING_MXN,
  formatMxnPrice,
  type ProBenefitId,
} from '@baby-buddy/core';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useThemeContext } from './ThemeProvider';

function BenefitIcon({
  id,
  color,
}: {
  readonly id: ProBenefitId;
  readonly color: string;
}) {
  switch (id) {
    case 'family_sync':
      return <Feather name="users" size={19} color={color} />;
    case 'shared_timers':
      return <Feather name="clock" size={19} color={color} />;
    case 'advanced_guides':
      return <Feather name="book-open" size={19} color={color} />;
    case 'no_ads':
      return <Feather name="eye-off" size={19} color={color} />;
    case 'cloud_backup':
      return <Feather name="cloud" size={19} color={color} />;
  }
}

export function ProDetailsModal({
  visible,
  onClose,
  onUpgrade,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onUpgrade: () => void;
}) {
  const { palette, iconsLoaded } = useThemeContext();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 justify-end"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
      >
        <Pressable className="flex-1" onPress={onClose} />
        <View
          className="rounded-t-3xl border-t px-4 pt-4 pb-6 gap-3"
          style={{
            maxHeight: '92%',
            backgroundColor: palette.bgCard,
            borderColor: palette.borderInteractive,
          }}
          accessibilityViewIsModal
        >
          <View className="flex-row items-start justify-between gap-3">
            <View className="min-w-0 flex-1 gap-1">
              <Text
                className="text-[11px] font-bold uppercase"
                style={{ color: palette.brandText }}
              >
                Baby Buddy MX Pro
              </Text>
              <Text
                className="text-xl font-extrabold"
                style={{ color: palette.textPrimary }}
              >
                Menos coordinación, más tranquilidad
              </Text>
              <Text
                className="text-xs leading-5"
                style={{ color: palette.textSecondary }}
              >
                Todo lo esencial sigue gratis. Pro suma herramientas para
                compartir el cuidado y tener más respaldo.
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="rounded-xl border items-center justify-center"
              style={{
                width: MIN_TOUCH_TARGET_PX,
                height: MIN_TOUCH_TARGET_PX,
                backgroundColor: palette.bgElevated,
                borderColor: palette.borderInteractive,
              }}
              accessibilityRole="button"
              accessibilityLabel="Cerrar detalles de Plan Pro"
            >
              {iconsLoaded ? (
                <Feather name="x" size={18} color={palette.textPrimary} />
              ) : (
                <Text style={{ color: palette.textPrimary }}>✕</Text>
              )}
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ gap: 10, paddingBottom: 4 }}
          >
            {PRO_BENEFIT_DETAILS_MX.map((benefit) => (
              <View
                key={benefit.id}
                className="rounded-2xl border p-3.5 gap-2"
                style={{
                  backgroundColor: palette.bgElevated,
                  borderColor: palette.borderInteractive,
                }}
              >
                <View className="flex-row items-start gap-2.5">
                  <View
                    className="items-center justify-center rounded-xl border"
                    style={{
                      width: 38,
                      height: 38,
                      backgroundColor: palette.brandSurface,
                      borderColor: palette.brandPrimary,
                    }}
                  >
                    {iconsLoaded ? (
                      <BenefitIcon
                        id={benefit.id}
                        color={palette.brandText}
                      />
                    ) : (
                      <Text style={{ color: palette.brandText }}>✓</Text>
                    )}
                  </View>
                  <View className="flex-1 gap-0.5">
                    <Text
                      className="text-sm font-bold"
                      style={{ color: palette.textPrimary }}
                    >
                      {benefit.titleMx}
                    </Text>
                    <Text
                      className="text-xs leading-4"
                      style={{ color: palette.textSecondary }}
                    >
                      {benefit.summaryMx}
                    </Text>
                  </View>
                </View>
                <Text
                  className="rounded-xl border px-3 py-2 text-xs font-semibold leading-4"
                  style={{
                    color: palette.brandText,
                    backgroundColor: palette.brandSurface,
                    borderColor: palette.brandPrimary,
                  }}
                >
                  {benefit.exampleMx}
                </Text>
              </View>
            ))}

            <View className="flex-row gap-2">
              <View
                className="flex-1 rounded-xl border p-3 gap-1"
                style={{
                  backgroundColor: palette.bgElevated,
                  borderColor: palette.borderInteractive,
                }}
              >
                <Text
                  className="text-xs font-bold"
                  style={{ color: palette.textPrimary }}
                >
                  Plan Gratuito
                </Text>
                <Text
                  className="text-[11px] leading-4"
                  style={{ color: palette.textSecondary }}
                >
                  Registro diario, guías básicas, Ropa y Clima, Salud y
                  Urgencias 911, siempre sin costo.
                </Text>
              </View>
              <View
                className="flex-1 rounded-xl border p-3 gap-1"
                style={{
                  backgroundColor: palette.brandSurface,
                  borderColor: palette.brandPrimary,
                }}
              >
                <Text
                  className="text-xs font-bold"
                  style={{ color: palette.brandText }}
                >
                  Plan Pro
                </Text>
                <Text
                  className="text-[11px] leading-4"
                  style={{ color: palette.textSecondary }}
                >
                  Familia conectada, cronómetros compartidos, guías avanzadas,
                  respaldo en la nube y sin anuncios.
                </Text>
              </View>
            </View>

            <View
              className="rounded-xl border p-3 gap-1"
              style={{
                backgroundColor: palette.bgElevated,
                borderColor: palette.brandPrimary,
              }}
            >
              <View className="flex-row items-center justify-between gap-2">
                <Text
                  className="text-xs font-bold"
                  style={{ color: palette.textPrimary }}
                >
                  Plan anual{' '}
                  {formatMxnPrice(PRO_PRICING_MXN.annual.priceMxn)}
                </Text>
                <Text
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{
                    color: palette.onBrandPrimary,
                    backgroundColor: palette.brandPrimary,
                  }}
                >
                  {PRO_PRICING_MXN.annual.badgeMx}
                </Text>
              </View>
              <Text
                className="text-[11px] leading-4"
                style={{ color: palette.textSecondary }}
              >
                Equivale a{' '}
                {formatMxnPrice(PRO_PRICING_MXN.annual.equivalentMonthlyMxn)}
                /mes. La activación actual es una prueba beta local; no se
                realiza ningún cobro.
              </Text>
            </View>
          </ScrollView>

          <View className="flex-row flex-wrap gap-2">
            <Pressable
              onPress={onClose}
              className="flex-1 rounded-xl border px-3 py-2 items-center justify-center"
              style={{
                minHeight: MIN_TOUCH_TARGET_PX,
                backgroundColor: palette.bgElevated,
                borderColor: palette.borderInteractive,
              }}
              accessibilityRole="button"
            >
              <Text
                className="text-xs font-semibold"
                style={{ color: palette.textSecondary }}
              >
                Seguir explorando
              </Text>
            </Pressable>
            <Pressable
              onPress={onUpgrade}
              className="flex-1 rounded-xl px-3 py-2 items-center justify-center"
              style={{
                minHeight: MIN_TOUCH_TARGET_PX,
                backgroundColor: palette.brandPrimary,
              }}
              accessibilityRole="button"
            >
              <Text
                className="text-xs font-bold text-center"
                style={{ color: palette.onBrandPrimary }}
              >
                Ver planes y activar beta
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
