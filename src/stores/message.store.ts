import { create } from 'zustand';

/** What the customer is told once the parcel has left, or once it can be picked up. */
export interface ShippedParcel { pickup?: boolean; name: string; whatsapp: string; order_number: string; courier: string; tracking_id: string; tracking_url: string; expected: string | null }
/** Kept outside the lists, because a shipped order leaves some of them the moment it is marked. */
export const useShippedMessage = create<{ parcel: ShippedParcel | null; show: (parcel: ShippedParcel) => void; close: () => void }>((set) => ({
  parcel: null, show: (parcel) => set({ parcel }), close: () => set({ parcel: null }),
}));
