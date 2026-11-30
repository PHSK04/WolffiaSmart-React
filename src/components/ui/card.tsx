import * as React from 'react';
import { cn } from './utils';

type CardSurface = 'panel' | 'metric' | 'chart' | 'toolbar' | 'flat' | 'focus';

function Card({
  className,
  surface = 'panel',
  ...props
}: React.ComponentProps<'div'> & { surface?: CardSurface }) {
  return (
    <div
      data-slot="card"
      data-surface={surface}
      className={cn(
        'flex flex-col gap-0 rounded-2xl border border-border/70 bg-card/95 text-card-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03),0_10px_30px_-24px_rgba(15,23,42,0.22)] backdrop-blur-md transition-[box-shadow,border-color,background-color] duration-200 dark:border-slate-800/80',
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        '@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-1.5 px-6 pb-4 pt-6 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-6',
        className,
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <h4
      data-slot="card-title"
      className={cn('text-base font-semibold leading-snug tracking-tight', className)}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return <p data-slot="card-description" className={cn('text-muted-foreground', className)} {...props} />;
}

function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-action"
      className={cn('col-start-2 row-span-2 row-start-1 self-start justify-self-end', className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('px-6 [&:last-child]:pb-6', className)} {...props} />;
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn('flex items-center px-6 pb-6 [.border-t]:pt-6', className)}
      {...props}
    />
  );
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent };
