'use client';

import { motion, type Variants } from 'framer-motion';

const group: Variants = { hidden: {}, shown: { transition: { staggerChildren: 0.08 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 24 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] } },
};

interface Props {
  children: React.ReactNode;
  className?: string;
}

/** Shows its RevealItem children one after another, once, when it scrolls into view. */
export function Reveal({ children, className }: Props) {
  return (
    <motion.div variants={group} initial="hidden" whileInView="shown" viewport={{ once: true, amount: 0.15 }} className={className}>
      {children}
    </motion.div>
  );
}

export function RevealItem({ children, className }: Props) {
  return <motion.div variants={item} className={className}>{children}</motion.div>;
}
