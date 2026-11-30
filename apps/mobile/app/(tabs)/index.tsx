import { STAGE_OVERVIEWS } from '@baby-buddy/content';
import { ScrollView, Text, View } from 'react-native';
import { DailyLogPanel } from '../../components/DailyLogPanel';
import { MascotAvatar } from '../../components/MascotAvatar';
import { ProUpgradeShortcut } from '../../components/ProUpgradeShortcut';
import { StageSelector } from '../../components/StageSelector';
import { useThemeContext } from '../../components/ThemeProvider';

export default function HoyScreen() {
  const {
    palette,
    selectedStage,
    childProfile,
  } = useThemeContext();

  return (
    <View className="flex-1" style={{ backgroundColor: palette.bgPrimary }}>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 24 }}
      >
        <View
          className="flex-row items-center gap-3"
          accessibilityHint={STAGE_OVERVIEWS[selectedStage].headlineMx}
        >
          <MascotAvatar variant="home" size="md" />
          <View className="flex-1 min-w-0 gap-0.5">
            <Text
              className="text-xl font-bold"
              style={{ color: palette.textPrimary }}
            >
              Registro diario
            </Text>
            <Text
              className="text-xs"
              style={{ color: palette.textSecondary }}
            >
              Tomas, pañales, siestas y eventos del día
            </Text>
          </View>
          <ProUpgradeShortcut />
        </View>

        <DailyLogPanel />

        {childProfile ? null : <StageSelector />}
      </ScrollView>
    </View>
  );
}
