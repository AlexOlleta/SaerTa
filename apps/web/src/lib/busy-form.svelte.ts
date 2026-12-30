import type { SubmitFunction } from '$app/forms';

/** Para `use:enhance`: dice si el formulario está en marcha y no deja enviarlo dos veces. */
export function busyForm({ reset = false }: { reset?: boolean } = {}) {
  let busy = $state(false);
  const submit: SubmitFunction = ({ cancel }) => {
    if (busy) {
      cancel();
      return;
    }
    busy = true;
    return async ({ update }) => {
      try {
        // Con un fallo no se vacía nunca, aunque `reset` sea cierto.
        await update({ reset });
      } finally {
        busy = false;
      }
    };
  };
  return {
    get busy() {
      return busy;
    },
    submit,
  };
}
