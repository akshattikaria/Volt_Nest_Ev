import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
const variants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 disabled:opacity-50 disabled:pointer-events-none min-h-11 px-5 py-3',
  {
    variants: {
      variant: {
        default: 'bg-teal-800 text-white hover:bg-teal-900 shadow-sm',
        outline: 'border border-stone-200 bg-white text-stone-800 hover:bg-stone-50',
        ghost: 'text-stone-700 hover:bg-stone-100',
        danger: 'bg-red-700 text-white hover:bg-red-800',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);
export function Button({
  asChild = false,
  className,
  variant,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(variants({ variant, className }))} {...props} />;
}
