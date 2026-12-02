import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Eliminación de Datos — Baby Buddy MX',
  description:
    'Instrucciones para eliminar de forma definitiva tus datos locales y de sincronización familiar en Baby Buddy MX.',
};

export default function EliminarDatosPage() {
  return (
    <article className="space-y-6">
      <header className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-text">
          Control de Datos · Google Play Data Safety
        </p>
        <h1 className="text-2xl font-bold text-ink-primary">
          Eliminación de Datos y Desvinculación
        </h1>
        <p className="text-sm text-ink-secondary">
          Puedes eliminar todos tus registros de Baby Buddy MX en cualquier
          momento sin necesidad de crear un ticket ni esperar plazos.
        </p>
      </header>

      <section className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-ink-primary">
          1. Eliminar todos los datos locales desde la app
        </h2>
        <ol className="list-decimal pl-5 space-y-2 text-sm text-ink-secondary">
          <li>
            Abre Baby Buddy MX y ve a la pestaña <strong>Configuración</strong>{' '}
            (o a la sección <strong>Salud</strong>).
          </li>
          <li>
            Selecciona <strong>Datos locales y privacidad</strong> y toca{' '}
            <strong>Eliminar datos de este dispositivo</strong>.
          </li>
          <li>
            Confirma la acción en <strong>Confirmar eliminación definitiva</strong>.
          </li>
        </ol>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Esta operación borra de forma inmediata e idempotente el perfil
          infantil, la bitácora diaria, la bitácora de salud, las preferencias
          de tema y las claves propias de Baby Buddy MX (`baby_buddy_mx:`),
          reiniciando la aplicación al estado inicial.
        </p>
      </section>

      <section className="rounded-2xl border border-border-subtle bg-bg-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-ink-primary">
          2. Desvincular y eliminar datos de sincronización familiar (nube)
        </h2>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Si vinculaste un código de hogar para sincronizar registros entre
          cuidadores:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-sm text-ink-secondary">
          <li>
            En <strong>Configuración → Compartir y sincronización familiar</strong>,
            desvincula el dispositivo y elimina los datos locales.
          </li>
          <li>
            Al desvincularse, el dispositivo deja de recibir notificaciones push
            (FCM) y deja de sincronizar cambios con el hogar.
          </li>
          <li>
            También puedes desinstalar la aplicación para remover por completo
            el almacenamiento local del sistema operativo.
          </li>
        </ul>
      </section>

      <footer className="flex flex-wrap gap-4 text-sm">
        <Link href="/privacidad" className="font-semibold underline text-brand-text">
          Ver Aviso de Privacidad
        </Link>
        <Link href="/terminos" className="font-semibold underline text-brand-text">
          Ver Términos y Condiciones
        </Link>
        <Link href="/" className="font-semibold underline text-ink-secondary">
          Ir a la aplicación
        </Link>
      </footer>
    </article>
  );
}
