import Feather from '@expo/vector-icons/Feather';
import {
  ACCESSORY_OPTIONS,
  BASE_LAYER_OPTIONS,
  CLOTHING_MAX_TEMP_C,
  CLOTHING_MIN_TEMP_C,
  DEFAULT_CLOTHING_CONTEXT,
  MID_LAYER_OPTIONS,
  MIN_TOUCH_TARGET_PX,
  OUTER_LAYER_OPTIONS,
  STAGE_SPECS,
  getDefaultOptimalLayers,
  getGarmentTogGuide,
  recommendClothing,
  type AccessoryId,
  type BabyHealthStatus,
  type BaseLayerId,
  type ClothingContextFlags,
  type ClothingEnvironment,
  type GarmentTogGuide,
  type IndoorLocation,
  type MidLayerId,
  type OutdoorTransport,
  type OutdoorWeatherCondition,
  type OuterLayerId,
  type SelectedLayersInput,
} from '@baby-buddy/core';
import { CLOTHING_ENGINE_METADATA } from '@baby-buddy/content';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SelectedLayersPreview } from '../../components/ClothingGarmentVisual';
import { GarmentTogGuideModal } from '../../components/GarmentTogGuideModal';
import { GuideDisclaimerHeader } from '../../components/GuideDisclaimerHeader';
import { MascotAvatar } from '../../components/MascotAvatar';
import { ProUpgradeShortcut } from '../../components/ProUpgradeShortcut';
import { StageSelector } from '../../components/StageSelector';
import { getCurrentDeviceCoords } from '../../lib/location';
import {
  loadPersistedClothingLayers,
  savePersistedClothingLayers,
} from '../../lib/localAdapter';
import { useThemeContext } from '../../components/ThemeProvider';

const EMPTY_LAYERS: SelectedLayersInput = {
  base: ['ninguna'],
  mid: ['ninguna'],
  outer: ['ninguna'],
  accessories: [],
};

const HEALTH_OPTIONS: readonly {
  readonly id: BabyHealthStatus;
  readonly label: string;
}[] = [
  { id: 'termino_sano', label: 'Bebé a término / sano' },
  { id: 'prematuro', label: 'Prematuro (+1)' },
  { id: 'fiebre', label: 'Fiebre (−1)' },
] as const;

const INDOOR_LOCATIONS: readonly {
  readonly id: IndoorLocation;
  readonly label: string;
}[] = [
  { id: 'cuna', label: 'Cuna / moisés' },
  { id: 'cama_colecho', label: 'Cama / colecho (−1)' },
  { id: 'despierto_casa', label: 'Despierto en casa' },
  { id: 'ninguno', label: 'Ninguno' },
] as const;

const OUTDOOR_TRANSPORTS: readonly {
  readonly id: OutdoorTransport;
  readonly label: string;
}[] = [
  { id: 'ninguno', label: 'Ninguno / en brazos' },
  { id: 'portabebe', label: 'Portabebé (−1)' },
  { id: 'carriola', label: 'Carriola' },
  { id: 'silla_auto', label: 'Silla de auto' },
] as const;

const INDOOR_EXTRAS: readonly {
  readonly key: 'hasAcOrFan' | 'canRollOver';
  readonly label: string;
}[] = [
  { key: 'hasAcOrFan', label: 'Clima / ventilador' },
  { key: 'canRollOver', label: 'Ya se voltea' },
] as const;

const WEATHER_CONDITIONS: readonly {
  readonly id: OutdoorWeatherCondition;
  readonly label: string;
}[] = [
  { id: 'soleado', label: 'Soleado' },
  { id: 'despejado_noche', label: 'Despejado (noche)' },
  { id: 'nublado', label: 'Nublado' },
  { id: 'lluvia', label: 'Lluvia' },
] as const;

function toggleMulti<T extends string>(
  list: readonly T[],
  id: T,
  noneId?: T,
): T[] {
  if (noneId && id === noneId) {
    return [noneId];
  }
  const withoutNone = noneId ? list.filter((x) => x !== noneId) : [...list];
  if (withoutNone.includes(id)) {
    const next = withoutNone.filter((x) => x !== id);
    return next.length === 0 && noneId ? [noneId] : next;
  }
  return [...withoutNone, id];
}

export default function RopaYClimaScreen() {
  const { palette, selectedStage, childProfile, iconsLoaded } =
    useThemeContext();
  const effectiveStage = childProfile ? childProfile.stageId : selectedStage;

  const [tempC, setTempC] = useState<number>(21);
  const [outdoorTempC, setOutdoorTempC] = useState<number | undefined>(undefined);
  const [weatherCity, setWeatherCity] = useState<string>('');
  const [detectingWeather, setDetectingWeather] = useState(false);
  const autoDetectedRef = useRef(false);
  useEffect(() => {
    if (autoDetectedRef.current) return;
    autoDetectedRef.current = true;
    void handleDetectWeather();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const environment: ClothingEnvironment = 'cuarto';
  const [context, setContext] = useState<ClothingContextFlags>(
    DEFAULT_CLOTHING_CONTEXT,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showTogInfo, setShowTogInfo] = useState(false);
  const [activeGuide, setActiveGuide] = useState<GarmentTogGuide | null>(null);
  const [customLayers, setCustomLayers] = useState<SelectedLayersInput | null>(
    null,
  );
  const [clothingFeedback, setClothingFeedback] = useState<string | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashClothingFeedback = useCallback((msg: string) => {
    setClothingFeedback(msg);
    if (feedbackTimerRef.current !== null) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => {
      setClothingFeedback(null);
    }, 3000);
  }, []);

  useEffect(() => {
    let active = true;
    void loadPersistedClothingLayers().then((saved) => {
      if (active && saved) {
        setCustomLayers(saved);
      }
    });
    return () => {
      active = false;
      if (feedbackTimerRef.current !== null) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const hasConfiguredClothing = customLayers !== null;
  const activeLayers = customLayers ?? EMPTY_LAYERS;

  const rec = recommendClothing({
    tempC,
    outdoorTempC,
    environment,
    stageId: effectiveStage,
    context,
    selectedLayers: activeLayers,
  });

  const handleApplyRecommendedClothing = () => {
    const recommended = getDefaultOptimalLayers({
      tempC,
      outdoorTempC,
      environment,
      stageId: effectiveStage,
      context,
    });
    setCustomLayers(recommended);
    void savePersistedClothingLayers(recommended);
    flashClothingFeedback('✓ Ropa recomendada seleccionada');
  };

  const handleSaveClothingConfig = () => {
    setCustomLayers(activeLayers);
    void savePersistedClothingLayers(activeLayers);
    setDrawerOpen(false);
    flashClothingFeedback('✓ Configuración de ropa guardada');
  };

  const handleClearClothingConfig = () => {
    setCustomLayers(null);
    void savePersistedClothingLayers(null);
    flashClothingFeedback('Configuración de ropa limpiada');
  };

  const toggleFlag = (key: keyof ClothingContextFlags) => {
    setContext((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const fetchJsonWithTimeout = async <T,>(
    url: string,
    timeoutMs = 6000,
  ): Promise<T> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  };

  const handleDetectWeather = async () => {
    if (detectingWeather) {
      return;
    }
    setDetectingWeather(true);
    try {
      let lat: number | null = null;
      let lon: number | null = null;
      let cityLabel = '';

      const deviceCoords = await getCurrentDeviceCoords();
      if (deviceCoords) {
        lat = deviceCoords.lat;
        lon = deviceCoords.lon;
        cityLabel = deviceCoords.city ?? '';
      }

      if (lat === null || lon === null) {
        try {
          const ipWho = await fetchJsonWithTimeout<{
            success?: boolean;
            latitude?: number;
            longitude?: number;
            city?: string;
          }>('https://ipwho.is/', 5000);
          if (
            ipWho.success !== false &&
            typeof ipWho.latitude === 'number' &&
            typeof ipWho.longitude === 'number'
          ) {
            lat = ipWho.latitude;
            lon = ipWho.longitude;
            cityLabel = ipWho.city ?? '';
          }
        } catch {
          // Fallback to geojs below.
        }
      }

      if (lat === null || lon === null) {
        const geo = await fetchJsonWithTimeout<{
          latitude?: string;
          longitude?: string;
          city?: string;
        }>('https://get.geojs.io/v1/ip/geo.json', 5000);
        const pLat = Number.parseFloat(geo.latitude ?? '');
        const pLon = Number.parseFloat(geo.longitude ?? '');
        if (Number.isFinite(pLat) && Number.isFinite(pLon)) {
          lat = pLat;
          lon = pLon;
          cityLabel = geo.city ?? '';
        }
      }

      if (lat === null || lon === null) {
        return;
      }

      const data = await fetchJsonWithTimeout<{
        current?: {
          temperature_2m?: number;
          wind_speed_10m?: number;
          rain?: number;
          weather_code?: number;
          is_day?: number;
        };
      }>(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,wind_speed_10m,rain,weather_code,is_day`,
        6000,
      );
      const t = data.current?.temperature_2m;
      if (typeof t === 'number' && Number.isFinite(t)) {
        const clamped = Math.min(
          CLOTHING_MAX_TEMP_C,
          Math.max(CLOTHING_MIN_TEMP_C, Math.round(t)),
        );
        const wind = (data.current?.wind_speed_10m ?? 0) >= 18;
        const rain = (data.current?.rain ?? 0) > 0;
        const code = data.current?.weather_code ?? 0;
        const isDay =
          typeof data.current?.is_day === 'number'
            ? data.current.is_day === 1
            : (() => {
                const h = new Date().getHours();
                return h >= 7 && h < 19;
              })();
        const cond: OutdoorWeatherCondition =
          rain || code >= 51
            ? 'lluvia'
            : code >= 2
              ? 'nublado'
              : isDay
                ? 'soleado'
                : 'despejado_noche';
        setOutdoorTempC(clamped);
        setWeatherCity(cityLabel);
        setContext((prev) => ({
          ...prev,
          weatherCondition: cond,
          isWindy: wind,
        }));
      }
    } catch {
      // Keep manual weather state when offline.
    } finally {
      setDetectingWeather(false);
    }
  };

  const weatherConditionLabel =
    WEATHER_CONDITIONS.find((w) => w.id === context.weatherCondition)?.label ?? '';

  return (
    <ScrollView
      className="flex-1"
      style={{ backgroundColor: palette.bgPrimary }}
      contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 32 }}
    >
      {/* Encabezado estándar con Baby Buddy */}
      <View className="flex-row items-center gap-3">
        <MascotAvatar variant="clima" size="md" />
        <View className="flex-1 min-w-0 gap-0.5">
          <Text
            className="text-xl font-bold"
            style={{ color: palette.textPrimary }}
          >
            Ropa y Clima
          </Text>
          <Text className="text-xs" style={{ color: palette.textSecondary }}>
            Capas recomendadas según temperatura y etapa ({STAGE_SPECS[effectiveStage].label})
          </Text>
        </View>
        <ProUpgradeShortcut />
      </View>

      {/* Recuadro de clima exterior en 2 filas */}
      <View
        className="rounded-2xl border px-3.5 py-2.5 gap-1.5"
        style={{
          backgroundColor: palette.bgCard,
          borderColor: palette.borderInteractive,
        }}
      >
        <View className="flex-row items-center justify-between gap-2">
          <Text
            numberOfLines={1}
            className="flex-1 text-xs font-bold"
            style={{ color: palette.textPrimary }}
          >
            {weatherCity ? `📍 ${weatherCity}` : '📍 Clima exterior'}
          </Text>
          <Pressable
            onPress={() => void handleDetectWeather()}
            disabled={detectingWeather}
            className="rounded-lg border px-2.5 py-1 justify-center"
            style={{
              minHeight: 32,
              backgroundColor: palette.bgElevated,
              borderColor: palette.borderInteractive,
            }}
            accessibilityRole="button"
            accessibilityLabel="Actualizar clima exterior"
          >
            <Text className="text-[11px] font-bold" style={{ color: palette.brandText }}>
              {detectingWeather ? 'Buscando…' : '↻ Actualizar'}
            </Text>
          </Pressable>
        </View>
        <Text className="text-xs font-semibold" style={{ color: palette.textSecondary }}>
          {detectingWeather
            ? 'Consultando temperatura exterior…'
            : outdoorTempC !== undefined
              ? `${outdoorTempC} °C · ${weatherConditionLabel}${context.isWindy ? ' · Con viento' : ''}`
              : 'Sin lectura automática — ajusta la temperatura abajo'}
        </Text>
      </View>

      {childProfile ? null : <StageSelector />}

      {/* 1. Temperatura interior */}
      <View
        className="rounded-2xl border px-4 py-3 gap-2.5"
        style={{
          backgroundColor: palette.bgCard,
          borderColor: palette.borderInteractive,
        }}
      >
        <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
          Temperatura interior
        </Text>

        <View className="flex-row items-center justify-between gap-2">
          <Pressable
            onPress={() =>
              setTempC((t) => Math.max(CLOTHING_MIN_TEMP_C, t - 1))
            }
            className="rounded-xl border px-4 py-1.5 justify-center"
            style={{
              minHeight: 42,
              backgroundColor: palette.bgElevated,
              borderColor: palette.borderInteractive,
            }}
          >
            <Text className="text-sm font-bold" style={{ color: palette.textPrimary }}>
              −1 °C
            </Text>
          </Pressable>
          <Text className="text-2xl font-bold" style={{ color: palette.brandText }}>
            {tempC} °C
          </Text>
          <Pressable
            onPress={() =>
              setTempC((t) => Math.min(CLOTHING_MAX_TEMP_C, t + 1))
            }
            className="rounded-xl border px-4 py-1.5 justify-center"
            style={{
              minHeight: 42,
              backgroundColor: palette.bgElevated,
              borderColor: palette.borderInteractive,
            }}
          >
            <Text className="text-sm font-bold" style={{ color: palette.textPrimary }}>
              +1 °C
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => toggleFlag('coldWalls')}
          className="rounded-xl border px-3.5 py-2 gap-1"
          style={{
            minHeight: MIN_TOUCH_TARGET_PX,
            backgroundColor: context.coldWalls
              ? palette.brandSurface
              : palette.bgElevated,
            borderColor: context.coldWalls
              ? palette.brandPrimary
              : palette.borderInteractive,
          }}
        >
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-xs font-bold flex-1" style={{ color: palette.textPrimary }}>
              Pared que da a la calle o ventana
            </Text>
            <Text className="text-[11px] font-bold" style={{ color: palette.brandText }}>
              {context.coldWalls ? 'Activo' : 'Desactivado'}
            </Text>
          </View>
          {context.coldWalls ? (
            <Text className="text-[11px] font-semibold" style={{ color: palette.brandText }}>
              {rec.wallEffectLabelMx}
            </Text>
          ) : null}
        </Pressable>
      </View>

      {/* 2. Justo debajo: Temperatura efectiva, Abrigo actual y Confort térmico */}
      <View
        className="rounded-2xl border px-3.5 py-3 gap-2.5"
        style={{
          backgroundColor: palette.bgCard,
          borderColor: palette.borderInteractive,
        }}
      >
        <View className="flex-row gap-2">
          <View
            className="flex-1 rounded-xl border px-3 py-2 gap-0.5"
            style={{
              backgroundColor: palette.bgElevated,
              borderColor: palette.borderInteractive,
            }}
          >
            <Text className="text-[10px] font-bold uppercase" style={{ color: palette.textMuted }}>
              Temp. efectiva
            </Text>
            <Text className="text-lg font-bold" style={{ color: palette.textPrimary }}>
              {rec.effectiveTempC} °C
            </Text>
            {context.coldWalls ? (
              <Text className="text-[10px]" style={{ color: palette.brandText }}>
                {rec.wallEffectLabelMx}
              </Text>
            ) : null}
          </View>

          <View
            className="flex-1 rounded-xl border px-3 py-2 gap-0.5"
            style={{
              backgroundColor: palette.bgElevated,
              borderColor: palette.borderInteractive,
            }}
          >
            <Text className="text-[10px] font-bold uppercase" style={{ color: palette.textMuted }}>
              Abrigo actual
            </Text>
            <Text className="text-lg font-bold" style={{ color: palette.textPrimary }}>
              {!hasConfiguredClothing
                ? 'Sin configurar'
                : rec.currentTog === null
                  ? 'Inseguro'
                  : `${rec.currentTog} TOG`}
            </Text>
            <Text className="text-[10px] font-bold" style={{ color: palette.brandText }}>
              Meta: {rec.recommendedTogRange.min}–{rec.recommendedTogRange.max}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
            Confort térmico
          </Text>
          <Pressable
            onPress={() => {
              if (!hasConfiguredClothing) {
                setDrawerOpen(true);
              }
            }}
            disabled={hasConfiguredClothing}
          >
            <Text
              numberOfLines={1}
              className="text-[11px] font-bold"
              style={{
                color: hasConfiguredClothing
                  ? palette.brandText
                  : palette.accentWarmText,
              }}
            >
              {hasConfiguredClothing
                ? 'Usando ropa configurada'
                : 'Verifica tu configuración de ropa'}
            </Text>
          </Pressable>
        </View>

        <View className="flex-row gap-1.5">
          {[
            { id: 'cold', label: 'Frío' },
            { id: 'optimal', label: 'Óptimo' },
            {
              id: 'overheat',
              label: rec.looseBlanketAlert ? 'Inseguro' : 'Calor',
            },
          ].map((seg) => {
            const active =
              hasConfiguredClothing &&
              (rec.comfortZone === seg.id ||
                (seg.id === 'overheat' && rec.comfortZone === 'unsafe_sleep'));
            return (
              <View
                key={seg.id}
                className="flex-1 rounded-xl border py-1.5 items-center"
                style={{
                  backgroundColor: active
                    ? seg.id === 'overheat'
                      ? palette.alertRedSurface
                      : palette.brandPrimary
                    : palette.bgElevated,
                  borderColor: active
                    ? seg.id === 'overheat'
                      ? palette.alertRed
                      : palette.brandPrimary
                    : palette.borderInteractive,
                  opacity: active ? 1 : 0.45,
                }}
              >
                <Text
                  className="text-xs font-bold"
                  style={{
                    color: active
                      ? seg.id === 'overheat'
                        ? palette.alertRedText
                        : palette.onBrandPrimary
                      : palette.textMuted,
                  }}
                >
                  {seg.label}
                </Text>
              </View>
            );
          })}
        </View>

        <View
          className="rounded-xl border px-3 py-2 gap-0.5"
          style={{
            backgroundColor:
              hasConfiguredClothing && rec.looseBlanketAlert
                ? palette.alertRedSurface
                : palette.bgElevated,
            borderColor:
              hasConfiguredClothing && rec.looseBlanketAlert
                ? palette.alertRed
                : palette.borderInteractive,
          }}
        >
          {!hasConfiguredClothing ? (
            <Text className="text-xs font-semibold" style={{ color: palette.textSecondary }}>
              Configura la ropa de tu bebé abajo o toca “Usar ropa recomendada” para evaluar su confort térmico.
            </Text>
          ) : (
            <>
              <Text
                className="text-xs font-bold"
                style={{
                  color: rec.looseBlanketAlert
                    ? palette.alertRedText
                    : palette.textPrimary,
                }}
              >
                {rec.looseBlanketAlert
                  ? 'Alerta de sueño inseguro (<12 meses)'
                  : rec.headlineMx}
              </Text>
              {rec.comfortZone !== 'optimal' || rec.looseBlanketAlert ? (
                <Text className="text-[11px] leading-4" style={{ color: palette.textSecondary }}>
                  {rec.togDeltaMx}
                </Text>
              ) : null}
            </>
          )}
        </View>

        {rec.doNotDoMx.length > 0 ? (
          <View
            className="rounded-xl border p-2.5 gap-1"
            style={{
              backgroundColor: palette.alertRedSurface,
              borderColor: palette.alertRed,
            }}
          >
            <Text className="text-[11px] font-bold uppercase" style={{ color: palette.alertRedText }}>
              Qué NO hacer
            </Text>
            {rec.doNotDoMx.map((item) => (
              <Text key={item} className="text-[11px]" style={{ color: palette.textPrimary }}>
                • {item}
              </Text>
            ))}
          </View>
        ) : null}

        {rec.emergency911Visible ? (
          <Pressable
            onPress={() => {
              void Linking.openURL('tel:911');
            }}
            className="rounded-xl flex-row items-center justify-center gap-2 px-4 py-3"
            style={{
              minHeight: MIN_TOUCH_TARGET_PX,
              backgroundColor: palette.alertRed,
            }}
          >
            {iconsLoaded ? (
              <Feather name="phone-call" size={18} color={palette.onAlertRedButton} />
            ) : null}
            <Text className="text-sm font-bold" style={{ color: palette.onAlertRedButton }}>
              Llamar al 911 (Gratis)
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Banner explicativo colapsable de TOG */}
      <View
        className="rounded-2xl border px-3.5 py-2.5 gap-1.5"
        style={{
          backgroundColor: palette.brandSurface,
          borderColor: palette.brandPrimary,
        }}
      >
        <Pressable
          onPress={() => setShowTogInfo((v) => !v)}
          className="flex-row items-center justify-between"
          style={{ minHeight: 36 }}
        >
          <Text className="text-xs font-bold" style={{ color: palette.brandText }}>
            ¿Qué significa TOG?
          </Text>
          <Text className="text-xs font-semibold" style={{ color: palette.brandText }}>
            {showTogInfo ? 'Ocultar' : 'Ver'}
          </Text>
        </Pressable>
        {showTogInfo ? (
          <Text className="text-xs leading-4" style={{ color: palette.textSecondary }}>
            TOG mide qué tanto calor retiene una prenda (a mayor número, más
            abriga). El valor a la derecha (+0.5, +1.0, +2.5…) se suma
            automáticamente. Toca ? en prendas de frío para identificar cuál tienes.
          </Text>
        ) : null}
      </View>

      {/* 2. Menú desplegable colapsable */}
      <View
        className="rounded-2xl border p-4 gap-3"
        style={{
          backgroundColor: palette.bgCard,
          borderColor: palette.borderInteractive,
        }}
      >
        <View className="flex-row items-center justify-between flex-wrap gap-2">
          <Text className="text-sm font-bold" style={{ color: palette.textPrimary }}>
            {hasConfiguredClothing ? 'Ropa configurada' : 'Ropa sin configurar'}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            <Pressable
              onPress={handleApplyRecommendedClothing}
              className="rounded-xl border px-3 py-2 justify-center"
              style={{
                minHeight: MIN_TOUCH_TARGET_PX,
                backgroundColor: palette.brandPrimary,
                borderColor: palette.brandPrimary,
              }}
            >
              <Text className="text-xs font-bold" style={{ color: palette.onBrandPrimary }}>
                Usar recomendada
              </Text>
            </Pressable>
            {hasConfiguredClothing ? (
              <Pressable
                onPress={handleClearClothingConfig}
                className="rounded-xl border px-3 py-2 justify-center"
                style={{
                  minHeight: MIN_TOUCH_TARGET_PX,
                  backgroundColor: palette.bgElevated,
                  borderColor: palette.borderInteractive,
                }}
              >
                <Text className="text-xs font-semibold" style={{ color: palette.textSecondary }}>
                  Limpiar
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setDrawerOpen((v) => !v)}
              className="rounded-xl border px-3 py-2 justify-center"
              style={{
                minHeight: MIN_TOUCH_TARGET_PX,
                backgroundColor: palette.brandSurface,
                borderColor: palette.brandPrimary,
              }}
            >
              <Text className="text-xs font-bold" style={{ color: palette.brandText }}>
                {drawerOpen ? 'Ocultar ▴' : 'Configurar ▾'}
              </Text>
            </Pressable>
          </View>
        </View>

        {clothingFeedback ? (
          <View
            className="rounded-xl border px-3 py-2"
            style={{
              backgroundColor: palette.brandSurface,
              borderColor: palette.brandPrimary,
            }}
          >
            <Text className="text-xs font-bold text-center" style={{ color: palette.brandText }}>
              {clothingFeedback}
            </Text>
          </View>
        ) : null}

        <SelectedLayersPreview
          base={activeLayers.base}
          mid={activeLayers.mid}
          outer={activeLayers.outer}
          accessories={activeLayers.accessories}
        />

        {drawerOpen ? (
          <View className="gap-4 pt-2 border-t" style={{ borderTopColor: palette.borderInteractive }}>
            <View className="gap-2">
              <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
                Estado del bebé
              </Text>
              <View className="flex-row flex-wrap justify-center gap-2">
                {HEALTH_OPTIONS.map((opt) => {
                  const selected = context.babyHealthStatus === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() =>
                        setContext((prev) => ({
                          ...prev,
                          babyHealthStatus: opt.id,
                          prematureOrLowWeight: opt.id === 'prematuro',
                          hasFever: opt.id === 'fiebre',
                        }))
                      }
                      className="rounded-full border px-3 py-2 justify-center"
                      style={{
                        minHeight: MIN_TOUCH_TARGET_PX,
                        backgroundColor: selected
                          ? palette.brandPrimary
                          : palette.bgElevated,
                        borderColor: selected
                          ? palette.brandPrimary
                          : palette.borderInteractive,
                      }}
                    >
                      <Text
                        className="text-xs font-bold"
                        style={{
                          color: selected
                            ? palette.onBrandPrimary
                            : palette.textPrimary,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {environment === 'cuarto' ? (
              <>
                <View className="gap-2">
                  <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
                    Dónde está el bebé
                  </Text>
                  <View className="flex-row flex-wrap justify-center gap-2">
                    {INDOOR_LOCATIONS.map((loc) => {
                      const selected = context.indoorLocation === loc.id;
                      return (
                        <Pressable
                          key={loc.id}
                          onPress={() =>
                            setContext((prev) => ({
                              ...prev,
                              indoorLocation: loc.id,
                            }))
                          }
                          className="rounded-full border px-3 py-2 justify-center"
                          style={{
                            minHeight: MIN_TOUCH_TARGET_PX,
                            backgroundColor: selected
                              ? palette.brandPrimary
                              : palette.bgElevated,
                            borderColor: selected
                              ? palette.brandPrimary
                              : palette.borderInteractive,
                          }}
                        >
                          <Text
                            className="text-xs font-semibold"
                            style={{
                              color: selected
                                ? palette.onBrandPrimary
                                : palette.textPrimary,
                            }}
                          >
                            {loc.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View className="gap-2">
                  <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
                    Extras de interior
                  </Text>
                  <View className="flex-row flex-wrap justify-center gap-2">
                    {INDOOR_EXTRAS.map((chip) => {
                      const active = context[chip.key];
                      return (
                        <Pressable
                          key={chip.key}
                          onPress={() => toggleFlag(chip.key)}
                          className="rounded-full border px-3 py-2 justify-center"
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
                            className="text-xs font-semibold"
                            style={{
                              color: active
                                ? palette.onBrandPrimary
                                : palette.textPrimary,
                            }}
                          >
                            {chip.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </>
            ) : (
              <>
                <View className="gap-2">
                  <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
                    Cómo van en el paseo
                  </Text>
                  <View className="flex-row flex-wrap justify-center gap-2">
                    {OUTDOOR_TRANSPORTS.map((tr) => {
                      const selected = context.outdoorTransport === tr.id;
                      return (
                        <Pressable
                          key={tr.id}
                          onPress={() =>
                            setContext((prev) => ({
                              ...prev,
                              outdoorTransport: tr.id,
                            }))
                          }
                          className="rounded-full border px-3 py-2 justify-center"
                          style={{
                            minHeight: MIN_TOUCH_TARGET_PX,
                            backgroundColor: selected
                              ? palette.brandPrimary
                              : palette.bgElevated,
                            borderColor: selected
                              ? palette.brandPrimary
                              : palette.borderInteractive,
                          }}
                        >
                          <Text
                            className="text-xs font-semibold"
                            style={{
                              color: selected
                                ? palette.onBrandPrimary
                                : palette.textPrimary,
                            }}
                          >
                            {tr.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View className="gap-2">
                  <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
                    Condiciones del exterior
                  </Text>
                  <View className="flex-row flex-wrap justify-center gap-2">
                    {WEATHER_CONDITIONS.map((w) => {
                      const selected = context.weatherCondition === w.id;
                      return (
                        <Pressable
                          key={w.id}
                          onPress={() =>
                            setContext((prev) => ({
                              ...prev,
                              weatherCondition: w.id,
                            }))
                          }
                          className="rounded-full border px-3 py-2 justify-center"
                          style={{
                            minHeight: MIN_TOUCH_TARGET_PX,
                            backgroundColor: selected
                              ? palette.brandPrimary
                              : palette.bgElevated,
                            borderColor: selected
                              ? palette.brandPrimary
                              : palette.borderInteractive,
                          }}
                        >
                          <Text
                            className="text-xs font-semibold"
                            style={{
                              color: selected
                                ? palette.onBrandPrimary
                                : palette.textPrimary,
                            }}
                          >
                            {w.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                    <Pressable
                      onPress={() => toggleFlag('isWindy')}
                      className="rounded-full border px-3 py-2 justify-center"
                      style={{
                        minHeight: MIN_TOUCH_TARGET_PX,
                        backgroundColor: context.isWindy
                          ? palette.brandPrimary
                          : palette.bgElevated,
                        borderColor: context.isWindy
                          ? palette.brandPrimary
                          : palette.borderInteractive,
                      }}
                    >
                      <Text
                        className="text-xs font-semibold"
                        style={{
                          color: context.isWindy
                            ? palette.onBrandPrimary
                            : palette.textPrimary,
                        }}
                      >
                        Con viento
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </>
            )}

            <View className="gap-2">
              <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
                1. Capa base (multi-selección)
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {BASE_LAYER_OPTIONS.map((opt) => {
                  const selected = activeLayers.base.includes(opt.id);
                  const guide = getGarmentTogGuide(opt.id);
                  const pillBg = selected ? palette.brandSurface : palette.bgElevated;
                  const pillBorder = selected ? palette.brandPrimary : palette.borderInteractive;
                  if (!guide) {
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() =>
                          setCustomLayers({
                            ...activeLayers,
                            base: toggleMulti<BaseLayerId>(
                              activeLayers.base,
                              opt.id,
                              'ninguna',
                            ),
                          })
                        }
                        className="rounded-full border px-3 py-2 justify-center"
                        style={{
                          minHeight: MIN_TOUCH_TARGET_PX,
                          backgroundColor: pillBg,
                          borderColor: pillBorder,
                        }}
                      >
                        <Text className="text-xs font-semibold" style={{ color: palette.textPrimary }}>
                          {opt.labelMx}{' '}
                          <Text style={{ color: palette.textMuted }}>
                            {opt.tog === null ? '' : opt.tog === 0 ? '(0 TOG)' : `(+${opt.tog} TOG)`}
                          </Text>
                        </Text>
                      </Pressable>
                    );
                  }
                  return (
                    <View
                      key={opt.id}
                      className="flex-row items-center rounded-full border overflow-hidden"
                      style={{
                        backgroundColor: pillBg,
                        borderColor: pillBorder,
                      }}
                    >
                      <Pressable
                        onPress={() =>
                          setCustomLayers({
                            ...activeLayers,
                            base: toggleMulti<BaseLayerId>(
                              activeLayers.base,
                              opt.id,
                              'ninguna',
                            ),
                          })
                        }
                        className="pl-3 pr-2.5 py-2 justify-center"
                        style={{ minHeight: MIN_TOUCH_TARGET_PX }}
                      >
                        <Text className="text-xs font-semibold" style={{ color: palette.textPrimary }}>
                          {opt.labelMx}{' '}
                          <Text style={{ color: palette.textMuted }}>
                            {opt.tog === null ? '' : opt.tog === 0 ? '(0 TOG)' : `(+${opt.tog} TOG)`}
                          </Text>
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setActiveGuide(guide)}
                        accessibilityRole="button"
                        accessibilityLabel={`Cómo identificar ${opt.labelMx}`}
                        className="border-l px-2.5 items-center justify-center"
                        style={{
                          minHeight: MIN_TOUCH_TARGET_PX,
                          minWidth: 40,
                          borderLeftColor: palette.borderInteractive,
                        }}
                      >
                        <Text className="text-xs font-bold" style={{ color: palette.brandText }}>
                          ?
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
                2. Capa media (multi-selección)
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {MID_LAYER_OPTIONS.map((opt) => {
                  const selected = activeLayers.mid.includes(opt.id);
                  const guide = getGarmentTogGuide(opt.id);
                  const pillBg = selected ? palette.brandSurface : palette.bgElevated;
                  const pillBorder = selected ? palette.brandPrimary : palette.borderInteractive;
                  if (!guide) {
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() =>
                          setCustomLayers({
                            ...activeLayers,
                            mid: toggleMulti<MidLayerId>(
                              activeLayers.mid,
                              opt.id,
                              'ninguna',
                            ),
                          })
                        }
                        className="rounded-full border px-3 py-2 justify-center"
                        style={{
                          minHeight: MIN_TOUCH_TARGET_PX,
                          backgroundColor: pillBg,
                          borderColor: pillBorder,
                        }}
                      >
                        <Text className="text-xs font-semibold" style={{ color: palette.textPrimary }}>
                          {opt.labelMx}{' '}
                          <Text style={{ color: palette.textMuted }}>
                            {opt.tog === null ? '' : opt.tog === 0 ? '(0 TOG)' : `(+${opt.tog} TOG)`}
                          </Text>
                        </Text>
                      </Pressable>
                    );
                  }
                  return (
                    <View
                      key={opt.id}
                      className="flex-row items-center rounded-full border overflow-hidden"
                      style={{
                        backgroundColor: pillBg,
                        borderColor: pillBorder,
                      }}
                    >
                      <Pressable
                        onPress={() =>
                          setCustomLayers({
                            ...activeLayers,
                            mid: toggleMulti<MidLayerId>(
                              activeLayers.mid,
                              opt.id,
                              'ninguna',
                            ),
                          })
                        }
                        className="pl-3 pr-2.5 py-2 justify-center"
                        style={{ minHeight: MIN_TOUCH_TARGET_PX }}
                      >
                        <Text className="text-xs font-semibold" style={{ color: palette.textPrimary }}>
                          {opt.labelMx}{' '}
                          <Text style={{ color: palette.textMuted }}>
                            {opt.tog === null ? '' : opt.tog === 0 ? '(0 TOG)' : `(+${opt.tog} TOG)`}
                          </Text>
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setActiveGuide(guide)}
                        accessibilityRole="button"
                        accessibilityLabel={`Cómo identificar ${opt.labelMx}`}
                        className="border-l px-2.5 items-center justify-center"
                        style={{
                          minHeight: MIN_TOUCH_TARGET_PX,
                          minWidth: 40,
                          borderLeftColor: palette.borderInteractive,
                        }}
                      >
                        <Text className="text-xs font-bold" style={{ color: palette.brandText }}>
                          ?
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
                3. Cobija, manta o saco (multi-selección)
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {OUTER_LAYER_OPTIONS.map((opt) => {
                  const selected = activeLayers.outer.includes(opt.id);
                  const guide = getGarmentTogGuide(opt.id);
                  const pillBg = selected ? palette.brandSurface : palette.bgElevated;
                  const pillBorder = selected ? palette.brandPrimary : palette.borderInteractive;
                  if (!guide) {
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() =>
                          setCustomLayers({
                            ...activeLayers,
                            outer: toggleMulti<OuterLayerId>(
                              activeLayers.outer,
                              opt.id,
                              'ninguna',
                            ),
                          })
                        }
                        className="rounded-full border px-3 py-2 justify-center"
                        style={{
                          minHeight: MIN_TOUCH_TARGET_PX,
                          backgroundColor: pillBg,
                          borderColor: pillBorder,
                        }}
                      >
                        <Text className="text-xs font-semibold" style={{ color: palette.textPrimary }}>
                          {opt.labelMx}{' '}
                          <Text style={{ color: palette.textMuted }}>
                            {opt.tog === null ? '' : opt.tog === 0 ? '(0 TOG)' : `(+${opt.tog} TOG)`}
                          </Text>
                        </Text>
                      </Pressable>
                    );
                  }
                  return (
                    <View
                      key={opt.id}
                      className="flex-row items-center rounded-full border overflow-hidden"
                      style={{
                        backgroundColor: pillBg,
                        borderColor: pillBorder,
                      }}
                    >
                      <Pressable
                        onPress={() =>
                          setCustomLayers({
                            ...activeLayers,
                            outer: toggleMulti<OuterLayerId>(
                              activeLayers.outer,
                              opt.id,
                              'ninguna',
                            ),
                          })
                        }
                        className="pl-3 pr-2.5 py-2 justify-center"
                        style={{ minHeight: MIN_TOUCH_TARGET_PX }}
                      >
                        <Text className="text-xs font-semibold" style={{ color: palette.textPrimary }}>
                          {opt.labelMx}{' '}
                          <Text style={{ color: palette.textMuted }}>
                            {opt.tog === null ? '' : opt.tog === 0 ? '(0 TOG)' : `(+${opt.tog} TOG)`}
                          </Text>
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setActiveGuide(guide)}
                        accessibilityRole="button"
                        accessibilityLabel={`Cómo identificar ${opt.labelMx}`}
                        className="border-l px-2.5 items-center justify-center"
                        style={{
                          minHeight: MIN_TOUCH_TARGET_PX,
                          minWidth: 40,
                          borderLeftColor: palette.borderInteractive,
                        }}
                      >
                        <Text className="text-xs font-bold" style={{ color: palette.brandText }}>
                          ?
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-xs font-bold uppercase" style={{ color: palette.textSecondary }}>
                4. Accesorios (gorro, guantes, calcetines)
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {ACCESSORY_OPTIONS.map((opt) => {
                  const currentAcc = activeLayers.accessories ?? [];
                  const selected = currentAcc.includes(opt.id);
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() =>
                        setCustomLayers({
                          ...activeLayers,
                          accessories: toggleMulti<AccessoryId>(
                            currentAcc,
                            opt.id,
                          ),
                        })
                      }
                      className="rounded-full border px-3 py-2 justify-center"
                      style={{
                        minHeight: MIN_TOUCH_TARGET_PX,
                        backgroundColor: selected
                          ? palette.brandSurface
                          : palette.bgElevated,
                        borderColor: selected
                          ? palette.brandPrimary
                          : palette.borderInteractive,
                      }}
                    >
                      <Text className="text-xs font-semibold" style={{ color: palette.textPrimary }}>
                        {opt.labelMx}{' '}
                        <Text style={{ color: palette.textMuted }}>
                          {opt.tog === null ? '' : opt.tog === 0 ? '(0 TOG)' : `(+${opt.tog} TOG)`}
                        </Text>
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="flex-row gap-2 pt-2 border-t" style={{ borderTopColor: palette.borderInteractive }}>
              <Pressable
                onPress={handleApplyRecommendedClothing}
                className="flex-1 rounded-xl border px-3 py-2.5 items-center justify-center"
                style={{
                  minHeight: MIN_TOUCH_TARGET_PX,
                  backgroundColor: palette.brandSurface,
                  borderColor: palette.brandPrimary,
                }}
              >
                <Text className="text-xs font-bold text-center" style={{ color: palette.brandText }}>
                  Usar ropa recomendada
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveClothingConfig}
                className="flex-1 rounded-xl px-4 py-2.5 items-center justify-center"
                style={{
                  minHeight: MIN_TOUCH_TARGET_PX,
                  backgroundColor: palette.brandPrimary,
                }}
              >
                <Text className="text-xs font-bold text-center" style={{ color: palette.onBrandPrimary }}>
                  Guardar
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      <GuideDisclaimerHeader metadata={CLOTHING_ENGINE_METADATA} />

      <GarmentTogGuideModal
        guide={activeGuide}
        onClose={() => setActiveGuide(null)}
      />
    </ScrollView>
  );
}
