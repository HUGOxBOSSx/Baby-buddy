import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Aviso de Privacidad — Baby Buddy MX',
  description:
    'Aviso de privacidad integral de Baby Buddy MX conforme a la LFPDPPP en México y políticas de seguridad de datos.',
};

export default function PrivacidadPage() {
  return (
    <article className="space-y-6">
      <header className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-text">
          Privacidad y Seguridad · México
        </p>
        <h1 className="text-2xl font-bold text-ink-primary">
          Aviso de Privacidad Integral
        </h1>
        <p className="text-sm text-ink-secondary">
          Última actualización: 1 de diciembre de 2026 · Aplicación: Baby Buddy MX
          (`mx.babybuddy.app`).
        </p>
      </header>

      <section className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-ink-primary">
          1. Principios de privacidad y funcionamiento local
        </h2>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Baby Buddy MX está diseñada para acompañar a madres, padres y
          cuidadores mayores de 18 años en México (etapa 0 a 6 años, unidades
          métricas °C, kg, cm, ml). La aplicación funciona de forma local en tu
          dispositivo sin requerir registro obligatorio, sin perfiles públicos de
          menores, sin publicidad dirigida y sin venta ni cesión de datos
          personales a terceros.
        </p>
      </section>

      <section className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-ink-primary">
          2. Datos que puedes registrar y cómo se procesan
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-sm text-ink-secondary">
          <li>
            <strong>Preferencias y perfil infantil local:</strong> apodo, fecha
            de nacimiento (o etapa de edad), sexo opcional, tema Día/Nocturno y
            aceptación de aviso inicial. Se almacenan localmente en tu
            dispositivo (`AsyncStorage` en móvil o `localStorage` en web).
          </li>
          <li>
            <strong>Bitácora diaria y de salud:</strong> registros de tomas,
            pañales, sueño, temperatura en °C, mediciones en kg/cm, vacunas y
            notas. Permanecen en tu dispositivo salvo que actives de manera
            voluntaria la sincronización familiar.
          </li>
          <li>
            <strong>Sincronización familiar opcional (Supabase):</strong> si
            decides vincular otro cuidador mediante un código de hogar, los
            registros del hogar se transmiten cifrados en tránsito (HTTPS/TLS) a
            nuestra infraestructura en Supabase únicamente para mantener
            sincronizados los dispositivos vinculados.
          </li>
          <li>
            <strong>Notificaciones push opcionales (Firebase Cloud Messaging):</strong>{' '}
            si habilitas notificaciones, se registra un token de dispositivo para
            avisar sobre cronómetros activos o recordatorios familiares. No se
            usa para rastreo publicitario.
          </li>
          <li>
            <strong>Clima local opcional (Open-Meteo):</strong> si autorizas el
            permiso de ubicación o consultas el clima exterior, se envían
            únicamente coordenadas aproximadas de forma efímera para obtener la
            temperatura en °C y recomendar capas de ropa, sin asociar identidad
            ni perfil infantil.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-ink-primary">
          3. Ausencia de anuncios y telemetría comercial
        </h2>
        <p className="text-sm leading-relaxed text-ink-secondary">
          La versión actual no muestra anuncios ni integra SDKs de rastreo
          publicitario, atribución comercial ni venta de datos. El acceso al
          botón de emergencias 911 México y a la información de seguridad es
          siempre gratuito y sin restricciones.
        </p>
      </section>

      <section className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-ink-primary">
          4. Derechos ARCO y eliminación de datos
        </h2>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Conforme a la Ley Federal de Protección de Datos Personales en
          Posesión de los Particulares (LFPDPPP), puedes acceder, rectificar,
          cancelar o eliminar tus datos en cualquier momento directamente desde
          la aplicación o siguiendo los pasos descritos en nuestra página de{' '}
          <Link href="/eliminar-datos" className="font-semibold underline text-brand-text">
            Eliminación de datos
          </Link>
          .
        </p>
      </section>

      <footer className="flex flex-wrap gap-4 text-sm">
        <Link href="/terminos" className="font-semibold underline text-brand-text">
          Ver Términos y Condiciones
        </Link>
        <Link href="/eliminar-datos" className="font-semibold underline text-brand-text">
          Cómo eliminar tus datos
        </Link>
        <Link href="/" className="font-semibold underline text-ink-secondary">
          Ir a la aplicación
        </Link>
      </footer>
    </article>
  );
}
