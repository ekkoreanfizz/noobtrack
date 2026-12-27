import { Building2, Cpu, Factory, HeartPulse, Landmark, Layers, RadioTower, ShoppingBasket, ShoppingBag, Flame, Zap, type LucideIcon } from 'lucide-react';

export const SECTOR_ICON: Record<string, LucideIcon> = {
  Technologie: Cpu, Santé: HeartPulse, Finance: Landmark, Industrie: Factory, 'Conso. cyclique': ShoppingBag, 'Conso. de base': ShoppingBasket,
  Énergie: Flame, Matériaux: Layers, Communication: RadioTower, 'Services publics': Zap, Immobilier: Building2,
};
