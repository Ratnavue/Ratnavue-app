"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Trash2 } from "lucide-react";
import { addHeroSlide, replaceHeroSlideImage, removeHeroSlide, updateHeroSlideAlt, updateHeroSlideFocus } from "@/actions/page-content";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";
import { Input, Label, FieldError } from "@/components/ui/Field";
import type { HeroSlide } from "@/lib/page-content";
import type { Market } from "@/lib/market-shared";
import { useBusyTransition } from "@/lib/hooks/useBusy";

function SlideRow({ slide, index, market }: { slide: HeroSlide; index: number; market: Market }) {
  const router = useRouter();
  const [pending, startTransition] = useBusyTransition();
  const [error, setError] = useState<string | null>(null);
  const [alt, setAlt] = useState(slide.alt);
  // Local draft while dragging, so the preview updates instantly; only
  // persisted (see handleFocusCommit) once the admin releases the
  // slider — an onChange-per-pixel save would spam the server action.
  const [focusX, setFocusX] = useState(slide.focusX ?? 50);
  const fileInput = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();

  function handleFocusCommit() {
    if (focusX === (slide.focusX ?? 50)) return;
    startTransition(async () => {
      await updateHeroSlideFocus(index, focusX, market);
      router.refresh();
    });
  }

  function handleReplace() {
    const file = fileInput.current?.files?.[0];
    if (!file) return;
    setError(null);
    const formData = new FormData();
    formData.set("file", file);
    startTransition(async () => {
      const result = await replaceHeroSlideImage(index, formData, market);
      if (!result.ok) setError(result.error);
      if (fileInput.current) fileInput.current.value = "";
      router.refresh();
    });
  }

  function handleAltBlur() {
    if (alt === slide.alt) return;
    startTransition(async () => {
      await updateHeroSlideAlt(index, alt, market);
      router.refresh();
    });
  }

  async function handleRemove() {
    if (!(await confirm("Remove this hero slide?"))) return;
    startTransition(async () => {
      const result = await removeHeroSlide(index, market);
      if (!result.ok) setError(result.error);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-surface p-4 sm:flex-row sm:items-center">
      {/* aspect-[9/16]: a portrait crop rather than the thumbnail's own
          landscape shape, deliberately — it's meant to preview roughly
          what a phone's h-dvh hero crop looks like (see HeroSlide.focusX),
          which a landscape-shaped preview box wouldn't demonstrate at all. */}
      <div className="relative aspect-[9/16] w-24 shrink-0 overflow-hidden rounded-md bg-ivory-soft sm:w-28">
        <Image src={slide.src} alt="" fill sizes="112px" className="object-cover" style={{ objectPosition: `${focusX}% 50%` }} />
      </div>
      <div className="flex-1">
        <Label htmlFor={`slide-alt-${index}`}>Alt text</Label>
        <Input
          id={`slide-alt-${index}`}
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          onBlur={handleAltBlur}
          placeholder="Describe the image for screen readers"
        />
        <div className="mt-3">
          <Label htmlFor={`slide-focus-${index}`}>Mobile crop focus ({focusX}%)</Label>
          <input
            id={`slide-focus-${index}`}
            type="range"
            min={0}
            max={100}
            value={focusX}
            onChange={(e) => setFocusX(Number(e.target.value))}
            onMouseUp={handleFocusCommit}
            onTouchEnd={handleFocusCommit}
            onKeyUp={handleFocusCommit}
            className="w-full accent-gold"
          />
          <p className="mt-1 text-xs text-charcoal/50">
            Where the subject sits — drag until it&apos;s centered in the tall preview above. Only matters on narrow
            screens; this photo is much wider than a phone&apos;s hero, so a phone shows only a slice of it.
          </p>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input ref={fileInput} type="file" accept="image/*" className="text-xs" />
          <Button type="button" variant="outline" size="sm" onClick={handleReplace} disabled={pending}>
            Replace
          </Button>
          <button
            type="button"
            onClick={handleRemove}
            disabled={pending}
            className="ml-auto flex items-center gap-1 text-xs text-red-700 hover:underline"
          >
            <Trash2 size={13} /> Remove
          </button>
        </div>
        <FieldError>{error ?? undefined}</FieldError>
      </div>
    </div>
  );
}

export function HeroSlidesManager({ slides, market = "intl" }: { slides: HeroSlide[]; market?: Market }) {
  const router = useRouter();
  const [pending, startTransition] = useBusyTransition();
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const altInput = useRef<HTMLInputElement>(null);

  function handleAdd() {
    const file = fileInput.current?.files?.[0];
    if (!file) return;
    setError(null);
    const formData = new FormData();
    formData.set("file", file);
    formData.set("alt", altInput.current?.value ?? "");
    startTransition(async () => {
      const result = await addHeroSlide(formData, market);
      if (!result.ok) setError(result.error);
      if (fileInput.current) fileInput.current.value = "";
      if (altInput.current) altInput.current.value = "";
      router.refresh();
    });
  }

  return (
    <div>
      <div className="space-y-3">
        {slides.map((slide, i) => (
          <SlideRow key={`${slide.src}-${i}`} slide={slide} index={i} market={market} />
        ))}
      </div>

      <div className="mt-5 rounded-lg border border-dashed border-border-subtle p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-charcoal/50">Add a slide</p>
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor="new-slide-file">Image</Label>
            <input id="new-slide-file" ref={fileInput} type="file" accept="image/*" className="text-sm" />
          </div>
          <div>
            <Label htmlFor="new-slide-alt">Alt text</Label>
            <Input id="new-slide-alt" ref={altInput} placeholder="Describe the image" className="w-64" />
          </div>
          <Button type="button" variant="gold" size="sm" onClick={handleAdd} disabled={pending}>
            {pending ? "Adding..." : "Add Slide"}
          </Button>
        </div>
        <FieldError>{error ?? undefined}</FieldError>
      </div>
    </div>
  );
}
