import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { SHOW_MONETIZATION_UI } from '../lib/distribution';
import { useThemeContext } from './ThemeProvider';

export function ProUpgradeShortcut() {
  const router = useRouter();
  const { palette, iconsLoaded, isPro } = useThemeContext();

  if (!SHOW_MONETIZATION_UI) {
    return null;
  }

  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: '/(tabs)/configuracion',
          params: { focus: 'pro' },
        })
      }
      hitSlop={8}
      className="flex-row items-center justify-center gap-1 rounded-full border px-2.5"
      style={{
        alignSelf: 'flex-start',
        height: 32,
        minWidth: 48,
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
          size={13}
          color={isPro ? palette.brandText : palette.onBrandPrimary}
        />
      ) : null}
      <Text
        className="text-[10px] font-bold"
        style={{ color: isPro ? palette.brandText : palette.onBrandPrimary }}
      >
        {isPro ? 'Pro' : 'Upgrade'}
      </Text>
    </Pressable>
  );
}
