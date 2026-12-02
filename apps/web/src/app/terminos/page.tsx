import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Términos y Condiciones — Baby Buddy MX',
  description:
    'Términos de uso y aviso informativo de Baby Buddy MX para madres, padres y cuidadores en México.',
};

export default function TerminosPage() {
  return (
    <article className="space-y-6">
      <header className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-text">
          Marco Legal · México
        </p>
        <h1 className="text-2xl font-bold text-ink-primary">
          Términos y Condiciones de Uso
        </h1>
        <p className="text-sm text-ink-secondary">
          Última actualización: 1 de diciembre de 2026 · Baby Buddy MX.
        </p>
      </header>

      <section className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-ink-primary">
          1. Carácter informativo y no médico
        </h2>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Baby Buddy MX es una herramienta educativa y de registro personal para
          madres, padres y cuidadores de niñas y niños de 0 a 6 años en México.
          Su contenido y sus herramientas no constituyen diagnóstico médico,
          prescripción, cálculo de dosis ni sustituyen la valoración presencial
          de tu pediatra o profesional de la salud.
        </p>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Ante cualquier señal de alarma o urgencia, comunícate de inmediato al
          911 México o acude al servicio de urgencias más cercano.
        </p>
      </section>

      <section className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-ink-primary">
          2. Público dirigido y uso responsable
        </h2>
        <p className="text-sm leading-relaxed text-ink-secondary">
          La aplicación está dirigida exclusivamente a personas adultas mayores
          de 18 años (madres, padres y cuidadores). Quien ingresa información
          del menor es responsable de su veracidad y del resguardo del código
          familiar en caso de activar la sincronización entre dispositivos.
        </p>
      </section>

      <section className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-ink-primary">
          3. Disponibilidad y gratuidad
        </h2>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Baby Buddy MX se ofrece de forma gratuita para su uso personal. El
          acceso a las funciones esenciales de seguridad, registro diario, ropa
          y clima, guías de orientación y enlace directo al 911 permanece libre
          y disponible sin conexión a internet.
        </p>
      </section>

      <footer className="flex flex-wrap gap-4 text-sm">
        <Link href="/privacidad" className="font-semibold underline text-brand-text">
          Ver Aviso de Privacidad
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
