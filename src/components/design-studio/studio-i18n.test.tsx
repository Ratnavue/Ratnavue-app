import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import de from "../../../messages/de.json";
import { StudioToolbar } from "./StudioToolbar";
import { LayersPanel } from "./LayersPanel";

const inGerman = (ui: React.ReactElement) =>
  render(
    <NextIntlClientProvider locale="de" messages={de}>
      {ui}
    </NextIntlClientProvider>,
  );

const noop = vi.fn();

describe("design studio in German", () => {
  it("toolbar buttons, templates and metals are German", () => {
    inGerman(
      <StudioToolbar
        selectionCount={0}
        paneCount={1}
        onAddShape={noop}
        onApplyTemplate={noop}
        onAddPane={noop}
        onRemovePane={noop}
        onCopy={noop}
        onPaste={noop}
        onDelete={noop}
        onRadialRepeat={noop}
        onBringToFront={noop}
        onSendToBack={noop}
        onSave={noop}
        saving={false}
        canPaste={false}
        symmetry={undefined}
        onSetSymmetry={noop}
        settingCenter={false}
        onToggleSetCenterTool={noop}
        hasSymmetryCenter={false}
        onClearSymmetryCenter={noop}
        metalKey="GOLD"
        onPickMetal={noop}
        metalApplicable={false}
        gemCutSlug="oval"
        onSetGemCut={noop}
        gemCarat={1}
        onSetGemCarat={noop}
        onPickGemColor={noop}
        gemApplicable={false}
        onUndo={noop}
        onRedo={noop}
        canUndo={false}
        canRedo={false}
        onOpenPreview3D={noop}
      />,
    );
    expect(screen.getByText("Rückgängig")).toBeInTheDocument();
    expect(screen.getByText("Schiene")).toBeInTheDocument();
    expect(screen.getByText("Aus")).toBeInTheDocument();
    expect(screen.getByTitle("Roségold")).toBeInTheDocument();
    expect(screen.getByText(/^Metall – klicken/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Vorlage"));
    expect(screen.getByText("Ringschienen")).toBeInTheDocument();
    expect(screen.getByText("Kette mit Anhänger")).toBeInTheDocument();
  });

  it("layers panel labels shapes in German", () => {
    inGerman(
      <LayersPanel
        shapes={[{ id: "s1", type: "prong", x: 0, y: 0, w: 10, h: 10, rotation: 0 } as never]}
        selectedIds={[]}
        onSelect={noop}
        onToggleHidden={noop}
        onMoveForward={noop}
        onMoveBackward={noop}
        symmetryActive={false}
        onToggleSymmetryExclude={noop}
      />,
    );
    expect(screen.getByText("Ebenen – oben ist vorn")).toBeInTheDocument();
    expect(screen.getByText("Krappe")).toBeInTheDocument();
  });
});
