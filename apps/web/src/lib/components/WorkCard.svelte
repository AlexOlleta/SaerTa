<script module lang="ts">
export interface Picking {
  on: boolean;
  onpick: (on: boolean) => void;
}
</script>

<script lang="ts">
import type { Placement } from '@saerta/domain';
import type { Snippet } from 'svelte';
import ClassroomLink from '#lib/components/ClassroomLink.svelte';
import ContentMark from '#lib/components/ContentMark.svelte';
import EditLink from '#lib/components/EditLink.svelte';
import FromClassroom from '#lib/components/FromClassroom.svelte';
import { t } from '#lib/i18n/t.ts';

// Una corrección en una línea, que se despliega. El borde dice cómo está en Classroom.
interface Props {
  code: string;
  name: string;
  link: string | null;
  /** Para cambiar la corrección. Sin él, la nota se puso en Classroom: una nube en el hueco del lápiz. */
  edit?: string;
  status: Placement;
  rubric: boolean;
  grade: number | null;
  comment: boolean;
  open: boolean;
  ontoggle: () => void;
  /** Casilla para enviarlo. Sin ella, aquí no se elige. */
  pick?: Picking | undefined;
  /** Etiquetas junto al nombre. */
  tags?: string[];
  children: Snippet;
}
let { code, name, link, edit, status, rubric, grade, comment, open, ontoggle, pick, tags = [], children }: Props = $props();
</script>

<article class="handover placed-{status}" aria-labelledby="trabajo-{code}">
  <div class="card-line">
    {#if pick}
      <label class="card-pick">
        <input type="checkbox" checked={pick.on} onchange={(e) => pick.onpick(e.currentTarget.checked)} />
        <span class="visually-hidden">{name}</span>
      </label>
    {/if}
    <h3>
      <button type="button" class="card-toggle" aria-expanded={open} aria-controls="detalle-{code}" onclick={ontoggle}>
        <svg class="line-icon chevron" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M9 5l7 7-7 7" />
        </svg>
        <span id="trabajo-{code}">{name}</span>
        <span class="visually-hidden">. {t(`handover.status.${status}`)}</span>
      </button>
    </h3>
    <div class="card-tools">
      {#each tags as tag (tag)}<span class="card-tag">{tag}</span>{/each}
      {#if link}<ClassroomLink href={link} label={t('handover.open', { name })} />{/if}
      {#if edit}<EditLink href={edit} label={t('handover.review', { name })} />{:else}<FromClassroom />{/if}
      <span class="card-marks">
        <ContentMark kind="rubric" has={rubric} />
        <ContentMark kind="grade" {grade} />
        <ContentMark kind="comment" has={comment} />
      </span>
    </div>
  </div>
  <div class="card-body" id="detalle-{code}" hidden={!open}>{@render children()}</div>
</article>
