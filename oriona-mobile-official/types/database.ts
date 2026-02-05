export interface Profile {
  id: string;
  email: string;
  wallet_balance: number;
  wallet_address?: string | null;
  total_yield_rate: number;
  xp: number;
  level: number;
  rank_percentile: number;
  todays_earnings: number;
  yesterdays_earnings: number;
  earnings_sparkline: number[];
  created_at: string;
  updated_at: string;
}

export interface Asset {
  id: string;
  name: string;
  description: string;
  image_url: string;
  total_value: number;
  fragment_price: number;
  total_fragments: number;
  available_fragments: number;
  base_yield_percent: number;
  current_yield_percent: number;
  category: string;
  created_at: string;
  price_history?: Array<{ price: number; timestamp: string }>;
}

export interface UserFragment {
  id: string;
  user_id: string;
  asset_id: string;
  fragments_owned: number;
  purchase_price_avg: number;
  drip_enabled?: boolean;
  created_at: string;
  updated_at: string;
  asset?: Asset;
}

export interface Transaction {
  id: string;
  user_id: string;
  asset_id: string;
  type: 'buy' | 'sell';
  fragments: number;
  price_per_fragment: number;
  total_amount: number;
  fee: number;
  created_at: string;
  asset?: Asset;
}

export interface GhostEvent {
  id: string;
  name: string;
  type: 'positive' | 'negative';
  description: string;
  effect: string;
  yield_modifier: number;
  trading_tax_modifier: number;
  duration_minutes: number;
  is_active: boolean;
  started_at: string | null;
  ends_at: string | null;
  created_at: string;
}

export interface MarketStats {
  id: string;
  timestamp: string;
  total_tvl: number;
  volume_24h: number;
  fees_24h: number;
  trades_last_hour: number;
  active_users: number;
}

export interface WhaleActivity {
  id: string;
  user_id: string;
  asset_id: string;
  action: 'buy' | 'sell';
  fragments: number;
  total_value: number;
  created_at: string;
  asset?: Asset;
}

export interface EarningsHistory {
  id: string;
  user_id: string;
  timestamp: string;
  amount: number;
  source: string;
  asset_id: string | null;
  asset?: Asset;
}
