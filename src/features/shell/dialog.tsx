import {
  Dialog as AriaDialog,
  Input,
  Modal,
  ModalOverlay,
  TextField,
} from "react-aria-components";
import { cx } from "@/utils/cx";

/** The cream card most popups use. */
export const sheetCard =
  "w-full rounded-3xl bg-cream p-6 text-center text-night-2 shadow-[0_20px_50px_rgba(0,0,0,.5)] [color-scheme:light]";

/** The brighter gold-edged card of the win and bonus popups. */
export const rewardCard =
  "relative w-full rounded-3xl border-[3px] border-[#f5c842] bg-gradient-to-b from-[#fffdf5] to-[#ffeec2] px-[22px] text-center text-night-2 shadow-[0_24px_60px_rgba(0,0,0,.5)]";

export const inputCls =
  "w-full rounded-xl border border-gold-2 bg-white px-3 py-2.5 text-[16px] text-ink outline-none focus:border-royal focus:ring-4 focus:ring-royal/15";

/** Centred popup over a dimmed page. Esc calls `onClose`, when there is one. */
export function Dialog({
  open,
  onClose,
  label,
  className = "z-[90]",
  children,
}: {
  open: boolean;
  onClose?: () => void;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <ModalOverlay
      isOpen={open}
      isKeyboardDismissDisabled={!onClose}
      onOpenChange={(next) => !next && onClose?.()}
      className={cx(
        // centred by the margins of the card, so a tall one can be scrolled to its top
        "fixed inset-0 flex overflow-y-auto bg-[rgba(10,2,30,.7)] p-5 backdrop-blur-sm",
        className,
      )}
    >
      <Modal className="m-auto w-full max-w-[330px] animate-pop outline-none">
        <AriaDialog aria-label={label} className="outline-none">
          {children}
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}

/** A text box in the popup style; its placeholder is also its name. */
export function Field({
  label,
  className,
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "password";
  autoFocus?: boolean;
  autoCapitalize?: string;
  maxLength?: number;
  isInvalid?: boolean;
  className?: string;
}) {
  return (
    <TextField {...props} aria-label={label} autoComplete="off">
      <Input
        placeholder={label}
        spellCheck={false}
        className={cx(inputCls, className)}
      />
    </TextField>
  );
}
