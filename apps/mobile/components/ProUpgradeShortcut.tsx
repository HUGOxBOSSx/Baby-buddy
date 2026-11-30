import Feather from '@expo/vector-icons/Feather';
import { MIN_TOUCH_TARGET_PX } from '@baby-buddy/core';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useThemeContext } from './ThemeProvider';

export function ProUpgradeShortcut() {
  const router = useRouter();
  const { palette, iconsLoaded, isPro } = useThemeContext();

  return (
    <View className="flex-row justify-end">
      <Pressable
        onPress={() =>
          router.push({
            pathname: '/(tabs)/configuracion',
            params: { focus: 'pro' },
          })
        }
        className="flex-row items-center justify-center gap-1.5 rounded-full border px-3.5 py-2"
        style={{
          minHeight: MIN_TOUCH_TARGET_PX,
          backgroundColor: isPro ? palette.brandSurface : palette.brandPrimary,
          borderColor: palette.brandPrimary,
        }}
        accessibilityRole="button"
        accessibilityLabel={
          isPro
            ? 'Ver mi Plan Pro en Configuración'
            : 'Mejorar a Plan Pro en Configuración'
        }
      >
        {iconsLoaded ? (
          <Feather
            name="star"
            size={15}
            color={isPro ? palette.brandText : palette.onBrandPrimary}
          />
        ) : null}
        <Text
          className="text-xs font-bold"
          style={{ color: isPro ? palette.brandText : palette.onBrandPrimary }}
        >
          {isPro ? 'Pro activo' : 'Upgrade a Pro'}
        </Text>
      </Pressable>
    </View>
  );
}
