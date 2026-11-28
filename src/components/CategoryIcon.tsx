import React from 'react';
import {
  Apple,
  Baby,
  BookOpen,
  Briefcase,
  Bus,
  Carrot,
  Coffee,
  Droplets,
  Dumbbell,
  Film,
  Flame,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Milk,
  Package,
  Pill,
  Plane,
  Shield,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  ShoppingBasket,
  Milk,
  Carrot,
  Apple,
  Fuel,
  Zap,
  Droplets,
  Smartphone,
  Wifi,
  Flame,
  Home,
  HeartPulse,
  GraduationCap,
  Bus,
  ShoppingBag,
  Film,
  Utensils,
  Plane,
  Wrench,
  Package,
  Coffee,
  Gift,
  Briefcase,
  Shield,
  Baby,
  Dumbbell,
  BookOpen,
  Sparkles,
  Wallet,
  Shirt,
  Pill,
  Landmark,
};

interface CategoryIconProps {
  name: string;
  size?: number;
  className?: string;
  color?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  name,
  size = 18,
  className = '',
  color,
}) => {
  const IconComp = ICON_MAP[name] ?? Package;
  return <IconComp size={size} className={className} color={color} strokeWidth={1.9} />;
};
