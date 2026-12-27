"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Circle, Minus, Link2, GripVertical, Type, Copy, ClipboardPaste, RotateCw, Trash2, Plus, X, Save, Gem as GemIcon, Info, Undo2, Redo2, BringToFront, SendToBack, Crosshair, Box } from "lucide-react";
import type { Shape, ShapeType } from "@/lib/design-studio/types";
import { TEMPLATE_CATEGORY_LABELS, templatesByCategory, type TemplateCategory } from "@/lib/design-studio/templates";
import { STANDARD_CUTS } from "@/lib/gem-constants";
import { GEM_COLOR_PRESETS, type GemColorPreset } from "@/lib/design-studio/gems";
import { resolveGemColor } from "@/components/gem-visualizer/color";
import { METAL_KEYS, METALS, type MetalKey } from "@/lib/design-studio/metals";
import { Select } from "@/components/ui/Field";
import { cn } from "@/lib/utils";

const SHAPE_BUTTONS = [
  { type: "band", icon: Circle },
  { type: "prong", icon: GripVertical },
  { type: "line", icon: Minus },
  { type: "chain", icon: Link2 },
  { type: "text", icon: Type },
] as const satisfies readonly { type: Exclude<ShapeType, "stone">; icon: typeof Circle }[];

const SYMMETRY_OPTIONS = [
  { value: null, label: "" },
  { value: 4, label: "4×" },
  { value: 6, label: "6×" },
  { value: 8, label: "8×" },
  { value: 12, label: "12×" },
];

function ToolButton({ onClick, disabled, title, children }: { onClick: () => void; disabled?: boolean; title: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="flex flex-col items-center gap-1 rounded-lg border border-border-subtle px-3 py-2 text-[11px] text-charcoal/70 transition-colors hover:border-charcoal/40 hover:text-charcoal disabled:opacity-40 disabled:hover:border-border-subtle"
    >
      {children}
    </button>
  );
}

interface StudioToolbarProps {
  selectionCount: number;
  paneCount: number;
  onAddShape: (type: ShapeType) => void;
  onApplyTemplate: (shapes: Shape[]) => void;
  onAddPane: () => void;
  onRemovePane: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDelete: () => void;
  onRadialRepeat: (count: number) => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onSave: () => void;
  saving: boolean;
  canPaste: boolean;
  symmetry: number | undefined;
  onSetSymmetry: (count: number | null) => void;
  settingCenter: boolean;
  onToggleSetCenterTool: () => void;
  hasSymmetryCenter: boolean;
  onClearSymmetryCenter: () => void;
  metalKey: MetalKey;
  onPickMetal: (metal: MetalKey) => void;
  metalApplicable: boolean;
  gemCutSlug: string;
  onSetGemCut: (slug: string) => void;
  gemCarat: number;
  onSetGemCarat: (carat: number) => void;
  onPickGemColor: (preset: GemColorPreset) => void;
  gemApplicable: boolean;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onOpenPreview3D: () => void;
}

export function StudioToolbar({
  selectionCount,
  paneCount,
  onAddShape,
  onApplyTemplate,
  onAddPane,
  onRemovePane,
  onCopy,
  onPaste,
  onDelete,
  onRadialRepeat,
  onBringToFront,
  onSendToBack,
  onSave,
  saving,
  canPaste,
  symmetry,
  onSetSymmetry,
  settingCenter,
  onToggleSetCenterTool,
  hasSymmetryCenter,
  onClearSymmetryCenter,
  metalKey,
  onPickMetal,
  metalApplicable,
  gemCutSlug,
  onSetGemCut,
  gemCarat,
  onSetGemCarat,
  onPickGemColor,
  gemApplicable,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onOpenPreview3D,
}: StudioToolbarProps) {
  const t = useTranslations("studio");
  const [repeatCount, setRepeatCount] = useState(8);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [gemOpen, setGemOpen] = useState(false);
  const [hintOpen, setHintOpen] = useState(true);

  return (
    <div className="space-y-2">
      {hintOpen && (
        <div className="flex items-start gap-2 rounded-lg border border-gold/30 bg-gold/10 px-3 py-2 text-xs text-charcoal/75">
          <Info size={14} className="mt-0.5 shrink-0 text-gold-deep" />
          <p className="flex-1">{t("hint")}</p>
          <button type="button" onClick={() => setHintOpen(false)} className="shrink-0 text-charcoal/40 hover:text-charcoal" title={t("dismiss")}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-start gap-4 rounded-xl border border-border-subtle bg-surface p-3">
        <div className="flex flex-wrap gap-1.5">
          <ToolButton title={t("undoTitle")} onClick={onUndo} disabled={!canUndo}>
            <Undo2 size={16} />
            {t("undo")}
          </ToolButton>
          <ToolButton title={t("redoTitle")} onClick={onRedo} disabled={!canRedo}>
            <Redo2 size={16} />
            {t("redo")}
          </ToolButton>
        </div>

        <div className="h-10 w-px bg-border-subtle max-sm:hidden" />

        <div className="flex flex-wrap gap-1.5">
          {SHAPE_BUTTONS.map(({ type, icon: Icon }) => (
            <ToolButton key={type} title={t(`shapeTitles.${type}`)} onClick={() => onAddShape(type)}>
              <Icon size={16} />
              {t(`shapes.${type}`)}
            </ToolButton>
          ))}

          <div className="relative">
            <ToolButton
              title={gemApplicable ? t("gemRestyleTitle") : t("gemInsertTitle")}
              onClick={() => setGemOpen((v) => !v)}
            >
              <GemIcon size={16} />
              {t("gem")}
            </ToolButton>
            {gemOpen && (
              <div className="absolute left-0 top-full z-20 mt-1 w-64 rounded-lg border border-border-subtle bg-surface p-3 shadow-lg">
                <label className="block text-[10px] uppercase tracking-wide text-charcoal/50" htmlFor="gem-cut">
                  {t("cut")}
                </label>
                <Select
                  id="gem-cut"
                  value={gemCutSlug}
                  onChange={(e) => onSetGemCut(e.target.value)}
                  className="mt-1 w-full rounded-lg border-border-subtle bg-surface px-2 py-1.5 text-xs"
                >
                  {STANDARD_CUTS.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </Select>

                <label className="mt-2 block text-[10px] uppercase tracking-wide text-charcoal/50" htmlFor="gem-carat">
                  {t("carat")}
                </label>
                <input
                  id="gem-carat"
                  type="number"
                  min={0.25}
                  max={20}
                  step={0.25}
                  value={gemCarat}
                  onChange={(e) => onSetGemCarat(Number(e.target.value) || 1)}
                  className="mt-1 w-full rounded-lg border border-border-subtle bg-surface px-2 py-1.5 text-xs"
                />

                <p className="mb-1.5 mt-2.5 text-[10px] uppercase tracking-wide text-charcoal/50">
                  {t("gemColor", { applies: gemApplicable ? "yes" : "no" })}
                </p>
                <div className="grid grid-cols-6 gap-1.5">
                  {GEM_COLOR_PRESETS.map((preset) => {
                    const swatch = resolveGemColor(preset.hue, preset.darkness, preset.saturation).base;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        title={preset.label}
                        onClick={() => {
                          onPickGemColor(preset);
                          setGemOpen(false);
                        }}
                        className="h-6 w-6 rounded-full border border-border-subtle transition-transform hover:scale-110"
                        style={{ backgroundColor: swatch }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="h-10 w-px bg-border-subtle max-sm:hidden" />

        <div>
          <p className="mb-1 text-[10px] uppercase tracking-wide text-charcoal/50">
            {t("metal", { applies: metalApplicable ? "yes" : "no" })}
          </p>
          <div className="flex gap-1.5">
            {METAL_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                title={t(`metals.${key}`)}
                onClick={() => onPickMetal(key)}
                className={cn("h-6 w-6 rounded-full border transition-transform hover:scale-110", metalKey === key ? "border-charcoal ring-1 ring-charcoal" : "border-border-subtle")}
                style={{ background: `linear-gradient(135deg, ${METALS[key].light}, ${METALS[key].base} 55%, ${METALS[key].dark})` }}
              />
            ))}
          </div>
        </div>

        <div className="h-10 w-px bg-border-subtle max-sm:hidden" />

        <div className="relative">
          <ToolButton title={t("templateTitle")} onClick={() => setTemplateOpen((v) => !v)}>
            <Plus size={16} />
            {t("template")}
          </ToolButton>
          {templateOpen && (
            <div className="absolute left-0 top-full z-20 mt-1 w-56 rounded-lg border border-border-subtle bg-surface p-2 shadow-lg">
              {(Object.keys(TEMPLATE_CATEGORY_LABELS) as TemplateCategory[]).map((category) => (
                <div key={category} className="mb-2 last:mb-0">
                  <p className="px-1 text-[10px] uppercase tracking-wide text-charcoal/50">{t(`templateCategories.${category}`)}</p>
                  {templatesByCategory(category).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        onApplyTemplate(tpl.build());
                        setTemplateOpen(false);
                      }}
                      className="block w-full rounded px-2 py-1.5 text-left text-xs text-charcoal/80 hover:bg-ivory-soft"
                    >
                      {t.has(`templates.${tpl.id}`) ? t(`templates.${tpl.id}`) : tpl.label}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="h-10 w-px bg-border-subtle max-sm:hidden" />

        <div className="flex flex-wrap gap-1.5">
          <ToolButton title={t("copyTitle")} onClick={onCopy} disabled={selectionCount === 0}>
            <Copy size={16} />
            {t("copy")}
          </ToolButton>
          <ToolButton title={t("pasteTitle")} onClick={onPaste} disabled={!canPaste}>
            <ClipboardPaste size={16} />
            {t("paste")}
          </ToolButton>
          <ToolButton title={t("deleteTitle")} onClick={onDelete} disabled={selectionCount === 0}>
            <Trash2 size={16} />
            {t("delete")}
          </ToolButton>
          <ToolButton title={t("toFrontTitle")} onClick={onBringToFront} disabled={selectionCount === 0}>
            <BringToFront size={16} />
            {t("toFront")}
          </ToolButton>
          <ToolButton title={t("toBackTitle")} onClick={onSendToBack} disabled={selectionCount === 0}>
            <SendToBack size={16} />
            {t("toBack")}
          </ToolButton>
        </div>

        <div className="h-10 w-px bg-border-subtle max-sm:hidden" />

        <div className="flex items-end gap-1.5">
          <div className="flex flex-col gap-1">
            <label htmlFor="repeat-count" className="px-1 text-[10px] uppercase tracking-wide text-charcoal/50">
              {t("repeat")}
            </label>
            <input
              id="repeat-count"
              type="number"
              min={2}
              max={72}
              value={repeatCount}
              onChange={(e) => setRepeatCount(Number(e.target.value) || 2)}
              className="w-16 rounded-lg border border-border-subtle bg-surface px-2 py-1.5 text-xs"
            />
          </div>
          <ToolButton
            title={t("aroundCircleTitle")}
            onClick={() => onRadialRepeat(repeatCount)}
            disabled={selectionCount === 0}
          >
            <RotateCw size={16} />
            {t("aroundCircle")}
          </ToolButton>
        </div>

        <div className="h-10 w-px bg-border-subtle max-sm:hidden" />

        <div>
          <p className="mb-1 text-[10px] uppercase tracking-wide text-charcoal/50" title={t("liveSymmetryTitle")}>
            {t("liveSymmetry")}
          </p>
          <div className="flex gap-1">
            {SYMMETRY_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => onSetSymmetry(opt.value)}
                title={opt.value ? t("symmetryOnTitle", { n: opt.value }) : t("symmetryOffTitle")}
                className={cn(
                  "rounded-md border px-2 py-1.5 text-[11px]",
                  (symmetry ?? null) === opt.value ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70 hover:border-charcoal/40",
                )}
              >
                {opt.value ? opt.label : t("symmetryOff")}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1 text-[10px] uppercase tracking-wide text-charcoal/50" title={t("symmetryCenterTitle")}>
            {t("symmetryCenter")}
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onToggleSetCenterTool}
              title={settingCenter ? t("placingCenterTitle") : t("setCenterTitle")}
              className={cn(
                "flex items-center gap-1 rounded-md border px-2 py-1.5 text-[11px]",
                settingCenter ? "border-charcoal bg-night text-cream" : "border-border-subtle text-charcoal/70 hover:border-charcoal/40",
              )}
            >
              <Crosshair size={13} />
              {settingCenter ? t("clickCanvas") : t("setCenter")}
            </button>
            {hasSymmetryCenter && (
              <button
                type="button"
                onClick={onClearSymmetryCenter}
                title={t("clearCenterTitle")}
                className="rounded-md border border-border-subtle px-2 py-1.5 text-[11px] text-charcoal/70 hover:border-charcoal/40"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="h-10 w-px bg-border-subtle max-sm:hidden" />

        <div className="flex flex-wrap gap-1.5">
          <ToolButton title={t("addPaneTitle")} onClick={onAddPane} disabled={paneCount >= 4}>
            <Plus size={16} />
            {t("addPane")}
          </ToolButton>
          <ToolButton title={t("removePaneTitle")} onClick={onRemovePane} disabled={paneCount <= 1}>
            <X size={16} />
            {t("removePane")}
          </ToolButton>
        </div>

        <div className="h-10 w-px bg-border-subtle max-sm:hidden" />

        <ToolButton title={t("preview3DTitle")} onClick={onOpenPreview3D}>
          <Box size={16} />
          {t("preview3D")}
        </ToolButton>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            title={t("saveTitle")}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60",
              "bg-night-soft text-cream hover:bg-night",
            )}
          >
            <Save size={14} />
            {saving ? t("saving") : t("save")}
          </button>
        </div>
      </div>
    </div>
  );
}
