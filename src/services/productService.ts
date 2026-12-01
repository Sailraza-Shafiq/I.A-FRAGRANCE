import {
  FRAGRANCES,
  type FragranceProduct,
  mapStoredProductToFragrance,
  type StoredProductDTO,
} from '../data/fragrances';

export interface AdminProductRecord extends StoredProductDTO {
  image_storage_path: string | null;
  created_at: string;
  updated_at?: string;
}

async function parseJsonResponse<T>(response: Response): Promise<T & {error?: string}> {
  const rawText = await response.text();
  if (!rawText) {
    return {} as T & {error?: string};
  }
  try {
    return JSON.parse(rawText) as T & {error?: string};
  } catch {
    return {} as T & {error?: string};
  }
}

export async function fetchStorefrontProducts(): Promise<FragranceProduct[]> {
  try {
    const response = await fetch('/api/products', {
      method: 'GET',
      headers: {Accept: 'application/json'},
      cache: 'no-store',
    });
    const data = await parseJsonResponse<{products?: StoredProductDTO[]}>(response);
    if (!response.ok || !Array.isArray(data.products)) {
      return FRAGRANCES;
    }
    return data.products.map((record, index) => mapStoredProductToFragrance(record, index));
  } catch {
    return FRAGRANCES;
  }
}

export async function fetchAdminProducts(): Promise<AdminProductRecord[]> {
  const response = await fetch('/api/admin/products', {
    method: 'GET',
    headers: {Accept: 'application/json'},
    cache: 'no-store',
  });

  const data = await parseJsonResponse<{products?: AdminProductRecord[]}>(response);
  if (!response.ok || !Array.isArray(data.products)) {
    throw new Error(
      data.error || `Failed to load products from the server (HTTP ${response.status}).`
    );
  }
  return data.products;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadAdminProductImage(file: File): Promise<{
  publicUrl: string;
  storagePath: string;
}> {
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!allowedTypes.has(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image file.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image file size must be 5 MB or smaller.');
  }

  const dataUrl = await readFileAsDataUrl(file);
  const response = await fetch('/api/admin/products/upload-image', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      mimeType: file.type,
      imageBase64: dataUrl,
    }),
  });

  const data = await parseJsonResponse<{publicUrl?: string; storagePath?: string}>(response);
  if (!response.ok || !data.publicUrl || !data.storagePath) {
    throw new Error(
      data.error || `Failed to upload product image (HTTP ${response.status}).`
    );
  }

  return {
    publicUrl: data.publicUrl,
    storagePath: data.storagePath,
  };
}

export async function createAdminProduct(payload: {
  name: string;
  price: number;
  description?: string;
  stock_count?: number;
  image_url: string;
  image_storage_path?: string | null;
}): Promise<AdminProductRecord> {
  const response = await fetch('/api/admin/products', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });

  const data = await parseJsonResponse<{product?: AdminProductRecord}>(response);
  if (!response.ok || !data.product) {
    throw new Error(data.error || `Unable to add product (HTTP ${response.status}).`);
  }
  return data.product;
}

export async function updateAdminProduct(
  productId: string,
  payload: {
    name?: string;
    price?: number;
    description?: string;
    stock_count?: number;
    image_url?: string;
    image_storage_path?: string | null;
  }
): Promise<AdminProductRecord> {
  const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });

  const data = await parseJsonResponse<{product?: AdminProductRecord}>(response);
  if (!response.ok || !data.product) {
    throw new Error(data.error || `Unable to update product (HTTP ${response.status}).`);
  }
  return data.product;
}

export async function deleteAdminProduct(productId: string): Promise<string> {
  const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });

  const data = await parseJsonResponse<{deletedId?: string}>(response);
  if (!response.ok || !data.deletedId) {
    throw new Error(data.error || `Unable to delete product (HTTP ${response.status}).`);
  }
  return data.deletedId;
}
