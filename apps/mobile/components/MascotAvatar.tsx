import { Image, View, type ImageSourcePropType } from 'react-native';

export type MascotVariant = 'home' | 'clima' | 'salud' | 'es_normal' | 'config';

const MASCOT_SOURCES: Record<MascotVariant, ImageSourcePropType> = {
  home: require('../assets/mascot/mascot-home.png') as ImageSourcePropType,
  clima: require('../assets/mascot/mascot-clima.png') as ImageSourcePropType,
  salud: require('../assets/mascot/mascot-salud.png') as ImageSourcePropType,
  es_normal: require('../assets/mascot/mascot-es-normal.png') as ImageSourcePropType,
  config: require('../assets/mascot/mascot-config.png') as ImageSourcePropType,
};

const SIZE_PX = {
  sm: 36,
  md: 64,
  lg: 80,
} as const;

export interface MascotAvatarProps {
  readonly variant: MascotVariant;
  readonly size?: 'sm' | 'md' | 'lg';
}

export function MascotAvatar({ variant, size = 'md' }: MascotAvatarProps) {
  const dim = SIZE_PX[size];

  return (
    <View
      className="items-center justify-center"
      style={{
        width: dim,
        height: dim,
        backgroundColor: 'transparent',
      }}
    >
      <Image
        source={MASCOT_SOURCES[variant]}
        style={{ width: dim, height: dim }}
        resizeMode="contain"
      />
    </View>
  );
}
