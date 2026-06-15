export interface Item {
  id: string;
  name: string;
  image?: string;
  binId?: string;
  correctBinId?: string;
}

export interface Bin {
  id: string;
  name: string;
  color?: string;
  bgColor?: string;
  borderColor?: string;
  description?: string;
}
