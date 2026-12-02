import { oneLess } from "@/lib/cart";

interface Props {
  quantity: number;
  max: number;
  onChange: (quantity: number) => void;
  /** Product name for screen readers, where a page shows more than one stepper. */
  name?: string;
}

const buttonClass = "h-10 w-10 cursor-pointer transition-colors hover:text-gold disabled:cursor-not-allowed disabled:opacity-40";

/** − quantity + with 40px buttons. */
export default function QuantityStepper({ quantity, max, onChange, name }: Props) {
  const of = name ? ` of ${name}` : "";
  return (
    <div className="flex items-center rounded-sm border border-line">
      <button
        type="button"
        className={buttonClass}
        onClick={() => onChange(oneLess(quantity, max))}
        disabled={quantity <= 1}
        aria-label={`Decrease quantity${of}`}
      >
        −
      </button>
      <span className="flex h-10 min-w-10 items-center justify-center border-x border-line px-3">{quantity}</span>
      <button
        type="button"
        className={buttonClass}
        onClick={() => onChange(quantity + 1)}
        disabled={quantity >= max}
        aria-label={`Increase quantity${of}`}
      >
        +
      </button>
    </div>
  );
}
