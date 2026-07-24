import Stripe from 'stripe';
import type { PlanTier } from '@/types';

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? '', {
  apiVersion: '2024-10-28.acacia',
  typescript: true,
});

export const PLAN_PRICE_IDS: Partial<Record<PlanTier, string>> = {
  pro: process.env.STRIPE_PRICE_ID_PRO,
  business: process.env.STRIPE_PRICE_ID_BUSINESS,
};

export const PLAN_DETAILS: Record<PlanTier, { name: string; price: string; features: string[] }> = {
  free: {
    name: 'Free',
    price: '$0',
    features: ['3 videos / day', '720p max resolution', 'Standard queue', 'Watermarked exports'],
  },
  pro: {
    name: 'Pro',
    price: '$29/mo',
    features: ['Unlimited videos', '4K resolution', 'Priority queue', 'No watermark', 'All styles'],
  },
  business: {
    name: 'Business',
    price: '$99/mo',
    features: ['Everything in Pro', 'Team seats', 'API access', 'Dedicated support', 'Custom models'],
  },
};
