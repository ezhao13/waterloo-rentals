import { z } from 'zod';

import { isoDateSchema } from './search-filters.js';
import { LAUNDRY_TYPES, LEASE_TERMS, LISTING_TYPES, PROPERTY_KINDS } from './enums.js';
import { LIMITS } from './limits.js';
import { NEIGHBOURHOOD_IDS } from './neighbourhoods.js';

/**
 * Landlord-supplied listing fields. The same schema validates the editor form in the browser and
 * the `createListing` / `updateListing` mutations on the server.
 */
export const ListingInputSchema = z
  .strictObject({
    title: z.string().trim().min(LIMITS.titleMin).max(LIMITS.titleMax),
    description: z.string().trim().min(LIMITS.descriptionMin).max(LIMITS.descriptionMax),
    type: z.enum(LISTING_TYPES),
    propertyKind: z.enum(PROPERTY_KINDS),
    bedrooms: z.int().min(0).max(LIMITS.bedroomsMax),
    bathrooms: z.number().min(LIMITS.bathroomsMin).max(LIMITS.bathroomsMax).multipleOf(0.5),
    rentCents: z.int().min(LIMITS.rentCentsMin).max(LIMITS.rentCentsMax),
    depositCents: z.int().min(LIMITS.depositCentsMin).max(LIMITS.depositCentsMax),
    availableFrom: isoDateSchema,
    leaseMonths: z.literal([...LEASE_TERMS]),
    furnished: z.boolean(),
    petsAllowed: z.boolean(),
    utilitiesIncluded: z.boolean(),
    parking: z.boolean(),
    laundry: z.enum(LAUNDRY_TYPES),
    neighbourhood: z.enum(NEIGHBOURHOOD_IDS),
    street: z.string().trim().min(3).max(120),
  })
  .superRefine((v, ctx) => {
    // Ontario's Residential Tenancies Act caps a rent deposit at one rental period.
    if (v.depositCents > v.rentCents) {
      ctx.addIssue({
        code: 'custom',
        path: ['depositCents'],
        message: 'A deposit can’t be more than one month’s rent',
      });
    }
    if (v.type === 'PRIVATE_ROOM' && v.bedrooms < 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['bedrooms'],
        message: 'A private room needs a unit with at least one bedroom',
      });
    }
  });

export type ListingInput = z.infer<typeof ListingInputSchema>;
