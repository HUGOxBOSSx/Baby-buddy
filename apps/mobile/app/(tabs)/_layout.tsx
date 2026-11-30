import Feather from '@expo/vector-icons/Feather';
import {
  CHILD_SEX_LABELS_MX,
  MIN_TOUCH_TARGET_PX,
  formatChildAgeCompactMx,
} from '@baby-buddy/core';
import { Tabs, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActiveTimerBanner } from '../../components/ActiveTimerBanner';
import { MascotAvatar } from '../../components/MascotAvatar';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { SimulatedAdBanner } from '../../components/SimulatedAdBanner';
import { useThemeContext } from '../../components/ThemeProvider';
import { subscribeNotificationResponse } from '../../lib/notifications';

function HeaderModeToggle() {
  const { mode, palette, toggleMode, iconsLoaded } = useThemeContext();
  const isNight = mode === 'night_3am';

  return (
    <Pressable
      onPress={toggleMode}
      hitSlop={8}
      className="flex-row items-center justify-center rounded-lg border px-2.5 py-1 gap-1"
      style={{
        height: 34,
        minWidth: MIN_TOUCH_TARGET_PX,
        backgroundColor: isNight ? palette.bgElevated : palette.brandSurface,
        borderColor: palette.borderInteractive,
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: isNight }}
      accessibilityLabel={
        isNight
          ? 'Modo nocturno activo. Toca para cambiar a Modo Calma de día'
          : 'Modo Calma activo. Toca para activar Modo nocturno'
      }
    >
      {iconsLoaded ? (
        <Feather
          name={isNight ? 'sun' : 'moon'}
          size={14}
          color={palette.brandText}
        />
      ) : null}
      <Text
        numberOfLines={1}
        className="text-[11px] font-bold"
        style={{ color: palette.brandText }}
      >
        {isNight ? 'Día' : 'Noche'}
      </Text>
    </Pressable>
  );
}

export default function TabsLayout() {
  const router = useRouter();
  const {
    palette,
    iconsLoaded,
    childProfile,
    childProfiles,
    selectChildProfile,
  } = useThemeContext();
  const [babySwitcherOpen, setBabySwitcherOpen] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    return subscribeNotificationResponse((tab) => {
      if (tab === 'vacunas') {
        router.push({
          pathname: '/(tabs)/salud',
          params: { tab: 'vacunas' },
        });
      }
    });
  }, [router]);
  const bottomPad = Math.max(insets.bottom, 6);
  const babyHeader = childProfile
    ? `${childProfile.nicknameMx} · ${formatChildAgeCompactMx(childProfile)} · ${CHILD_SEX_LABELS_MX[childProfile.sex ?? 'no_especificado']}`
    : null;

  return (
    <View className="flex-1">
      <Tabs
      screenOptions={{
        headerShown: true,
        headerStyle: {
          backgroundColor: palette.bgCard,
        },
        headerShadowVisible: false,
        headerTintColor: palette.textPrimary,
        headerTitleStyle: {
          color: palette.textPrimary,
          fontWeight: '700',
          fontSize: 15,
        },
        header: () => (
          <View
            style={{
              backgroundColor: palette.bgCard,
              borderBottomWidth: 1,
              borderBottomColor: palette.borderInteractive,
            }}
          >
            <View
              className="flex-row items-center justify-between gap-2"
              style={{
                paddingTop: insets.top + 6,
                paddingBottom: 8,
                paddingHorizontal: 12,
              }}
            >
              <Pressable
                onPress={() => router.push('/(tabs)/configuracion')}
                className="flex-1 min-w-0 flex-row items-center gap-2 rounded-xl pr-2"
                style={{ minHeight: MIN_TOUCH_TARGET_PX }}
                accessibilityRole="button"
                accessibilityLabel={
                  childProfile
                    ? 'Cambiar datos del bebé'
                    : 'Configurar datos del bebé'
                }
              >
                <MascotAvatar variant="home" size="sm" />
                <View className="flex-1 min-w-0">
                  <Text
                    numberOfLines={1}
                    className="text-sm font-bold"
                    style={{ color: palette.textPrimary }}
                  >
                    {babyHeader ?? 'Baby Buddy MX'}
                  </Text>
                  <View className="flex-row items-center gap-1">
                    {iconsLoaded ? (
                      <Feather name="edit-2" size={11} color={palette.brandText} />
                    ) : null}
                    <Text
                      numberOfLines={1}
                      className="text-[11px] font-semibold"
                      style={{ color: palette.brandText }}
                    >
                      {childProfile ? 'Editar perfil' : 'Configurar bebé'}
                    </Text>
                  </View>
                </View>
              </Pressable>
              <View className="flex-row items-center gap-1.5">
                {childProfiles.length > 0 ? (
                  <Pressable
                    onPress={() => setBabySwitcherOpen(true)}
                    hitSlop={6}
                    className="flex-row items-center justify-center rounded-lg border px-2 py-1 gap-1"
                    style={{
                      height: 34,
                      minWidth: MIN_TOUCH_TARGET_PX,
                      backgroundColor: palette.bgElevated,
                      borderColor: palette.borderInteractive,
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Cambiar bebé activo"
                  >
                    {iconsLoaded ? (
                      <Feather name="users" size={13} color={palette.brandText} />
                    ) : null}
                    <Text
                      numberOfLines={1}
                      className="text-[11px] font-bold"
                      style={{ color: palette.textPrimary }}
                    >
                      Cambiar
                    </Text>
                  </Pressable>
                ) : null}
                <HeaderModeToggle />
              </View>
            </View>
            <ActiveTimerBanner />
            <Modal
              visible={babySwitcherOpen}
              transparent
              animationType="fade"
              onRequestClose={() => setBabySwitcherOpen(false)}
            >
              <Pressable
                className="flex-1 justify-center px-5"
                style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
                onPress={() => setBabySwitcherOpen(false)}
              >
                <Pressable
                  onPress={() => {}}
                  className="rounded-2xl border p-4 gap-3"
                  style={{
                    backgroundColor: palette.bgCard,
                    borderColor: palette.borderInteractive,
                  }}
                >
                  <Text
                    className="text-base font-bold"
                    style={{ color: palette.textPrimary }}
                  >
                    Cambiar bebé
                  </Text>
                  <View className="gap-2">
                    {childProfiles.map((p) => {
                      const active = p.id === childProfile?.id;
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => {
                            void selectChildProfile(p.id);
                            setBabySwitcherOpen(false);
                          }}
                          className="flex-row items-center justify-between rounded-xl border px-3 py-2.5"
                          style={{
                            minHeight: MIN_TOUCH_TARGET_PX,
                            backgroundColor: active
                              ? palette.brandPrimary
                              : palette.bgElevated,
                            borderColor: active
                              ? palette.brandPrimary
                              : palette.borderInteractive,
                          }}
                        >
                          <Text
                            className="text-xs font-bold"
                            style={{
                              color: active
                                ? palette.onBrandPrimary
                                : palette.textPrimary,
                            }}
                          >
                            {p.nicknameMx} · {formatChildAgeCompactMx(p)}
                          </Text>
                          {active ? (
                            <Text
                              className="text-xs font-bold"
                              style={{ color: palette.onBrandPrimary }}
                            >
                              ✓ Activo
                            </Text>
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                  <View className="flex-row gap-2 pt-1">
                    <Pressable
                      onPress={() => {
                        setBabySwitcherOpen(false);
                        router.push('/(tabs)/configuracion');
                      }}
                      className="flex-1 rounded-xl border px-3 py-2 items-center justify-center"
                      style={{
                        minHeight: MIN_TOUCH_TARGET_PX,
                        backgroundColor: palette.brandSurface,
                        borderColor: palette.brandPrimary,
                      }}
                    >
                      <Text
                        className="text-xs font-bold"
                        style={{ color: palette.brandText }}
                      >
                        Agregar / editar bebé
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setBabySwitcherOpen(false)}
                      className="rounded-xl border px-4 py-2 items-center justify-center"
                      style={{
                        minHeight: MIN_TOUCH_TARGET_PX,
                        backgroundColor: palette.bgElevated,
                        borderColor: palette.borderInteractive,
                      }}
                    >
                      <Text
                        className="text-xs font-semibold"
                        style={{ color: palette.textSecondary }}
                      >
                        Cerrar
                      </Text>
                    </Pressable>
                  </View>
                </Pressable>
              </Pressable>
            </Modal>
          </View>
        ),
        tabBarActiveTintColor: palette.brandText,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarStyle: {
          backgroundColor: palette.bgCard,
          borderTopColor: palette.borderInteractive,
          borderTopWidth: 1,
          minHeight: 64,
          height: 64 + bottomPad,
          paddingTop: 6,
          paddingBottom: bottomPad,
        },
        tabBarItemStyle: {
          minHeight: MIN_TOUCH_TARGET_PX,
          minWidth: MIN_TOUCH_TARGET_PX,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        sceneStyle: {
          backgroundColor: palette.bgPrimary,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Registro diario',
          tabBarLabel: 'Registro',
          tabBarAccessibilityLabel: 'Pestaña Registro diario',
          tabBarIcon: ({ color, size }) =>
            iconsLoaded ? (
              <Feather name="home" size={size} color={color} />
            ) : (
              <View className="w-5 h-5 items-center justify-center">
                <Text style={{ color, fontWeight: '700' }}>•</Text>
              </View>
            ),
        }}
      />
      <Tabs.Screen
        name="ropa-y-clima"
        options={{
          title: 'Ropa y Clima',
          tabBarLabel: 'Ropa y Clima',
          tabBarAccessibilityLabel: 'Pestaña Ropa y Clima',
          tabBarIcon: ({ color, size }) =>
            iconsLoaded ? (
              <Feather name="cloud" size={size} color={color} />
            ) : (
              <View className="w-5 h-5 items-center justify-center">
                <Text style={{ color, fontWeight: '700' }}>•</Text>
              </View>
            ),
        }}
      />
      <Tabs.Screen
        name="salud"
        options={{
          title: 'Salud',
          tabBarLabel: 'Salud',
          tabBarAccessibilityLabel: 'Pestaña Salud y emergencias 911',
          tabBarIcon: ({ color, size }) =>
            iconsLoaded ? (
              <Feather name="heart" size={size} color={color} />
            ) : (
              <View className="w-5 h-5 items-center justify-center">
                <Text style={{ color, fontWeight: '700' }}>•</Text>
              </View>
            ),
        }}
      />
      <Tabs.Screen
        name="guias"
        options={{
          title: '¿Es normal?',
          tabBarLabel: '¿Es normal?',
          tabBarAccessibilityLabel: 'Pestaña ¿Es normal?',
          tabBarIcon: ({ color, size }) =>
            iconsLoaded ? (
              <Feather name="book-open" size={size} color={color} />
            ) : (
              <View className="w-5 h-5 items-center justify-center">
                <Text style={{ color, fontWeight: '700' }}>•</Text>
              </View>
            ),
        }}
      />
      <Tabs.Screen
        name="configuracion"
        options={{
          title: 'Configuraciones',
          tabBarLabel: 'Config.',
          tabBarAccessibilityLabel: 'Pestaña Configuraciones',
          tabBarIcon: ({ color, size }) =>
            iconsLoaded ? (
              <Feather name="settings" size={size} color={color} />
            ) : (
              <View className="w-5 h-5 items-center justify-center">
                <Text style={{ color, fontWeight: '700' }}>•</Text>
              </View>
            ),
        }}
      />
      </Tabs>
      <SimulatedAdBanner floatingBottomOffset={64 + bottomPad} />
      <ProPaywallModal />
    </View>
  );
}
