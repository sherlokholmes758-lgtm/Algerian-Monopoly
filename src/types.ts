import { Language } from './translations';

export type ColorGroup = 
  | 'Brown' 
  | 'LightBlue' 
  | 'Pink' 
  | 'Orange' 
  | 'Red' 
  | 'Yellow' 
  | 'Green' 
  | 'DarkBlue' 
  | 'Railroad' 
  | 'Utility' 
  | 'Special';

export interface Property {
  id: string;
  name: string; // This will be used as a key for translations
  price: number;
  rent: number; // This will be the BaseRent
  colorGroup: ColorGroup;
  type: 'property' | 'go' | 'jail' | 'tax' | 'chance' | 'chest' | 'parking' | 'go-to-jail' | 'utility' | 'railroad';
  position: number;
}

export interface Player {
  id: number;
  name: string;
  money: number;
  position: number;
  color: string;
  properties: string[]; // IDs of owned properties
  isBankrupt: boolean;
}

export interface Card {
  id: string; // Added ID for translation lookup
  description: string;
  moneyEffect: number;
  moveToPosition: number; // -1 if no movement, -3 for relative back 3
}

export interface TradeOffer {
  fromPlayerId: number;
  toPlayerId: number;
  offeredMoney: number;
  requestedMoney: number;
  offeredPropertyIds: string[];
  requestedPropertyIds: string[];
}

export interface GameState {
  players: Player[];
  currentPlayerIndex: number;
  properties: Record<string, string | null>; // propertyId -> ownerId (or null)
  houses: Record<string, number>; // propertyId -> number of houses
  dice: [number, number];
  logs: string[];
  chanceCards: Card[];
  communityChestCards: Card[];
  currentCard: { card: Card; type: 'Chance' | 'Community Chest' } | null;
  language: Language;
  currentTrade: TradeOffer | null;
}
