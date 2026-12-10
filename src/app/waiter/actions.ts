'use server';

import { DEFAULT_HOTEL_SLUG, prisma } from '@/lib/prisma';
import { isWaiterEnabled } from '@/lib/features';
import { getWaiterPortalIdentity } from '@/lib/waiter-auth';

type RequestedItem = {
  menuItemId: string;
  quantity: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(message: string) {
  return { ok: false as const, message };
}

export async function createWaiterOrder(input: unknown) {
  if (!isWaiterEnabled()) return fail('Waiter access is not available.');

  const identity = await getWaiterPortalIdentity();
  if (!identity) return fail('Your session has expired. Please sign in again.');

  if (!isRecord(input)) return fail('Invalid order details.');

  const locationType = input.locationType;
  if (locationType !== 'TABLE' && locationType !== 'ROOM') {
    return fail('Choose a table or room.');
  }

  if (
    typeof input.locationNumber !== 'string' ||
    input.locationNumber.trim().length === 0 ||
    input.locationNumber.trim().length > 20 ||
    !/^[A-Za-z0-9 -]+$/.test(input.locationNumber.trim())
  ) {
    return fail('Enter a valid table or room number.');
  }

  const rawNote = input.note === null || input.note === undefined ? '' : input.note;
  if (typeof rawNote !== 'string' || rawNote.trim().length > 500) {
    return fail('The note must be 500 characters or fewer.');
  }

  const rawItems = input.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
    return fail('Add between 1 and 50 dishes to the order.');
  }

  const requestedItems: RequestedItem[] = [];
  const seenItemIds = new Set<string>();

  for (const rawItem of rawItems) {
    if (!isRecord(rawItem)) return fail('Invalid dish in the order.');

    const menuItemId = rawItem.menuItemId;
    const quantity = rawItem.quantity;
    if (
      typeof menuItemId !== 'string' ||
      menuItemId.trim().length === 0 ||
      menuItemId.length > 64 ||
      typeof quantity !== 'number' ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 99
    ) {
      return fail('One or more dish quantities are invalid.');
    }

    const normalizedId = menuItemId.trim();
    if (seenItemIds.has(normalizedId)) return fail('Each dish can only appear once in the order.');
    seenItemIds.add(normalizedId);
    requestedItems.push({ menuItemId: normalizedId, quantity });
  }

  try {
    const hotel = await prisma.hotel.findUnique({
      where: { slug: DEFAULT_HOTEL_SLUG },
      select: { id: true },
    });
    if (!hotel) return fail('The restaurant is not configured.');

    const menuItems = await prisma.menuItem.findMany({
      where: {
        id: { in: requestedItems.map((item) => item.menuItemId) },
        isAvailable: true,
        category: { hotelId: hotel.id },
      },
      select: {
        id: true,
        name: true,
        price: true,
        priceUsd: true,
        category: { select: { name: true } },
      },
    });

    if (menuItems.length !== requestedItems.length) {
      return fail('One or more dishes are no longer available. Refresh the menu and try again.');
    }

    const menuItemsById = new Map(menuItems.map((item) => [item.id, item]));
    const orderItems = [];

    for (const requestedItem of requestedItems) {
      const menuItem = menuItemsById.get(requestedItem.menuItemId);
      if (!menuItem) {
        return fail('One or more dishes are no longer available. Refresh the menu and try again.');
      }

      const unitPrice = Number(menuItem.price);
      const unitPriceUsd = menuItem.priceUsd === null ? null : Number(menuItem.priceUsd);
      if (
        !Number.isFinite(unitPrice) ||
        unitPrice < 0 ||
        (unitPriceUsd !== null && (!Number.isFinite(unitPriceUsd) || unitPriceUsd < 0)) ||
        (unitPrice === 0 && unitPriceUsd === null)
      ) {
        return fail('A selected dish has an invalid price. Refresh the menu and try again.');
      }

      orderItems.push({
        menuItemId: menuItem.id,
        name: menuItem.name,
        categoryName: menuItem.category.name,
        quantity: requestedItem.quantity,
        unitPrice: menuItem.price,
        unitPriceUsd: menuItem.priceUsd,
      });
    }

    const order = await prisma.order.create({
      data: {
        hotelId: hotel.id,
        locationType,
        locationNumber: input.locationNumber.trim(),
        waiterName: identity.name,
        note: rawNote.trim() || null,
        items: { create: orderItems },
      },
      select: {
        id: true,
        number: true,
        locationType: true,
        locationNumber: true,
        waiterName: true,
        note: true,
        status: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            name: true,
            categoryName: true,
            quantity: true,
            unitPrice: true,
            unitPriceUsd: true,
          },
        },
      },
    });

    const locationLabel = locationType === 'TABLE' ? 'Table' : 'Room';
    return {
      ok: true as const,
      message: `Order #${order.number} saved for ${locationLabel} ${order.locationNumber}.`,
      order: {
        id: order.id,
        number: order.number,
        locationType: order.locationType,
        locationNumber: order.locationNumber,
        waiterName: order.waiterName,
        note: order.note,
        status: order.status,
        createdAt: order.createdAt.toISOString(),
        items: order.items.map((item) => ({
          id: item.id,
          name: item.name,
          categoryName: item.categoryName,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
          unitPriceUsd: item.unitPriceUsd === null ? null : Number(item.unitPriceUsd),
        })),
      },
    };
  } catch (error) {
    console.error(
      'Failed to save waiter order:',
      error instanceof Error ? error.message : 'Unknown database error'
    );
    return fail('Could not save the order. Please try again.');
  }
}
