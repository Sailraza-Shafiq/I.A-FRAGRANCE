import {
  FRAGRANCES,
  type FragranceProduct,
  mapStoredProductToFragrance,
  type StoredProductDTO,
} from '../data/fragrances';
import {getAdminAuthHeaders, notifyAdminUnauthorizedIfNeeded} from './adminAuthService';

export interface AdminProductRecord extends StoredProductDTO {
  image_storage_path: string | null;
  created_at: string;
  updated_at?: string;
}

async function parseJsonResponse<T>(response: Response): Promise<T & {error?: string}> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const rawText = await response.text();
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {} as T & {error?: string};
  }
  if (contentType.includes('text/html') || /^<(?:!doctype|html)/i.test(trimmed)) {
    return {
      error: `API returned HTML instead of JSON (HTTP ${response.status}). Ensure /api/* routes reach the backend.`,
    } as T & {error?: string};
  }
  try {
    return JSON.parse(trimmed) as T & {error?: string};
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
    headers: getAdminAuthHeaders({Accept: 'application/json'}),
    cache: 'no-store',
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
  const data = await parseJsonResponse<{products?: AdminProductRecord[]}>(response);
  if (!response.ok || !Array.isArray(data.products)) {
    throw new Error(
      data.error || `Failed to load products from the server (HTTP ${response.status}).`
    );
  }
  return data.products;
}

export async function uploadAdminProductImage(file: File): Promise<{
  publicUrl: string;
  storagePath: string;
}> {
  const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!allowedTypes.has(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image file.');
  }
  if (file.size > 4.5 * 1024 * 1024) {
    throw new Error('Image file size must be 4.5 MB or smaller for serverless upload.');
  }

  // Send raw binary directly (avoids +33% base64 JSON expansion against serverless payload limits)
  const response = await fetch('/api/admin/products/upload-image', {
    method: 'POST',
    headers: getAdminAuthHeaders({
      'Content-Type': file.type,
      Accept: 'application/json',
    }),
    body: file,
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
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
    headers: getAdminAuthHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }),
    body: JSON.stringify(payload),
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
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
    headers: getAdminAuthHeaders({
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }),
    body: JSON.stringify(payload),
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
  const data = await parseJsonResponse<{product?: AdminProductRecord}>(response);
  if (!response.ok || !data.product) {
    throw new Error(data.error || `Unable to update product (HTTP ${response.status}).`);
  }
  return data.product;
}

export async function deleteAdminProduct(productId: string): Promise<string> {
  const response = await fetch(`/api/admin/products/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
    headers: getAdminAuthHeaders({Accept: 'application/json'}),
  });

  notifyAdminUnauthorizedIfNeeded(response.status);
  const data = await parseJsonResponse<{deletedId?: string}>(response);
  if (!response.ok || !data.deletedId) {
    throw new Error(data.error || `Unable to delete product (HTTP ${response.status}).`);
  }
  return data.deletedId;
}
