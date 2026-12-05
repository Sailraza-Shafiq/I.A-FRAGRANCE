import {type ChangeEvent, type FormEvent, useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowDownUp,
  ArrowLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import type {OrderStatus} from '../services/orderService';
import {
  type AdminAuthMode,
  fetchAdminAuthStatus,
  loginAdminRequest,
  logoutAdminRequest,
  onAdminUnauthorized,
  setupInitialAdminPasswordRequest,
} from '../services/adminAuthService';
import {
  ADMIN_ORDER_STATUSES,
  type AdminCustomerRecord,
  type AdminOrderRecord,
  type AdminOrderCounts,
  deleteAdminOrder,
  fetchAdminCustomers,
  fetchAdminOrderDetail,
  fetchAdminOrders,
  updateAdminOrderStatus,
} from '../services/adminOrderService';
import {
  type AdminProductRecord,
  createAdminProduct,
  deleteAdminProduct,
  fetchAdminProducts,
  updateAdminProduct,
  uploadAdminProductImage,
} from '../services/productService';

const EMPTY_COUNTS: AdminOrderCounts = {
  total: 0,
  total_sales: 0,
  Pending: 0,
  Confirmed: 0,
  Processing: 0,
  Shipped: 0,
  Delivered: 0,
  Cancelled: 0,
};

function getStatusClass(status: OrderStatus): string {
  switch (status) {
    case 'Pending':
      return 'text-[#9A4D62] border-[#E3C1CB] bg-[#FDF0F3]';
    case 'Confirmed':
      return 'text-[#1E40AF] border-[#1E40AF]/25 bg-[#EFF6FF]';
    case 'Processing':
      return 'text-[#6D28D9] border-[#6D28D9]/25 bg-[#F5F3FF]';
    case 'Shipped':
      return 'text-[#0F766E] border-[#0F766E]/25 bg-[#F0FDFA]';
    case 'Delivered':
      return 'text-[#15803D] border-[#15803D]/25 bg-[#F0FDF4]';
    case 'Cancelled':
      return 'text-[#B91C1C] border-[#B91C1C]/25 bg-[#FEF2F2]';
  }
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatDateShort(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(date);
}

function formatCurrency(amount: number): string {
  const value = Number(amount || 0);
  return `PKR ${value.toLocaleString('en-US', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function sumOrderQuantity(order: AdminOrderRecord): number {
  return order.order_items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
}

export function AdminDashboard() {
  const [authChecking, setAuthChecking] = useState(true);
  const [authMode, setAuthMode] = useState<AdminAuthMode>('env');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<'orders' | 'customers' | 'products'>('orders');
  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRecord[]>([]);
  const [products, setProducts] = useState<AdminProductRecord[]>([]);
  const [counts, setCounts] = useState<AdminOrderCounts>(EMPTY_COUNTS);

  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  const [activeOrder, setActiveOrder] = useState<AdminOrderRecord | null>(null);
  const [customerHistory, setCustomerHistory] = useState<AdminOrderRecord[]>([]);
  const [customerSummary, setCustomerSummary] = useState<{
    total_orders: number;
    total_spent: number;
  } | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [updatingStatus, setUpdatingStatus] = useState<OrderStatus | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminOrderRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Product Management State
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProductRecord | null>(null);
  const [productName, setProductName] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [productStock, setProductStock] = useState('');
  const [productImageFile, setProductImageFile] = useState<File | null>(null);
  const [productImagePreview, setProductImagePreview] = useState<string>('');
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [deleteProductTarget, setDeleteProductTarget] = useState<AdminProductRecord | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);

  const loadProductsData = useCallback(async () => {
    setProductsLoading(true);
    setProductsError(null);
    try {
      const list = await fetchAdminProducts();
      setProducts(list);
    } catch (err) {
      setProductsError(err instanceof Error ? err.message : 'Unable to load products from Supabase.');
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const loadDashboardData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [ordersResult, customersResult] = await Promise.all([
          fetchAdminOrders(),
          fetchAdminCustomers().catch(() => [] as AdminCustomerRecord[]),
        ]);

        setOrders(ordersResult.orders);
        setCounts(ordersResult.counts);
        setCustomers(customersResult);

        setActiveOrder((prev) =>
          prev ? ordersResult.orders.find((o) => o.id === prev.id) ?? null : null
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load orders from Supabase.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }

      void loadProductsData();
    },
    [loadProductsData]
  );

  const checkAuthSession = useCallback(async () => {
    setAuthChecking(true);
    setAuthError(null);
    try {
      const status = await fetchAdminAuthStatus();
      setAuthMode(status.mode);
      setIsAuthenticated(status.authenticated);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to reach admin authentication service.'
      );
      setIsAuthenticated(false);
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkAuthSession();
  }, [checkAuthSession]);

  useEffect(() => {
    return onAdminUnauthorized(() => {
      setIsAuthenticated(false);
      setOrders([]);
      setCustomers([]);
      setProducts([]);
      setCounts(EMPTY_COUNTS);
      setActiveOrder(null);
      setAuthError('Your admin session expired or requires sign-in.');
    });
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      void loadDashboardData(false);
    }
  }, [isAuthenticated, loadDashboardData]);

  const handleAdminSignIn = async (e: FormEvent) => {
    e.preventDefault();
    if (authSubmitting) return;
    if (!authPassword.trim()) {
      setAuthError('Please enter your admin password.');
      return;
    }

    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const result = await loginAdminRequest(authPassword);
      setAuthMode(result.mode);
      setIsAuthenticated(true);
      setAuthPassword('');
      setAuthConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminInitialSetup = async (e: FormEvent) => {
    e.preventDefault();
    if (authSubmitting) return;
    const trimmed = authPassword.trim();
    if (trimmed.length < 8) {
      setAuthError('Please choose a password of at least 8 characters.');
      return;
    }
    if (trimmed !== authConfirmPassword.trim()) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const result = await setupInitialAdminPasswordRequest(trimmed);
      setAuthMode(result.mode);
      setIsAuthenticated(true);
      setAuthPassword('');
      setAuthConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to save admin password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminSignOut = async () => {
    await logoutAdminRequest();
    setIsAuthenticated(false);
    setOrders([]);
    setCustomers([]);
    setProducts([]);
    setCounts(EMPTY_COUNTS);
    setActiveOrder(null);
    setFeedback(null);
    setError(null);
    void checkAuthSession();
  };

  useEffect(() => {
    return () => {
      if (productImagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(productImagePreview);
      }
    };
  }, [productImagePreview]);

  const resetProductForm = () => {
    if (productImagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(productImagePreview);
    }
    setEditingProduct(null);
    setProductName('');
    setProductPrice('');
    setProductDescription('');
    setProductStock('');
    setProductImageFile(null);
    setProductImagePreview('');
    setProductFormError(null);
  };

  const openAddProductForm = () => {
    resetProductForm();
    setShowProductForm(true);
    setActiveTab('products');
  };

  const openEditProductForm = (product: AdminProductRecord) => {
    resetProductForm();
    setEditingProduct(product);
    setProductName(product.name);
    setProductPrice(String(product.price));
    setProductDescription(product.description ?? '');
    setProductStock(String(product.stock_count));
    setProductImagePreview(product.image_url);
    setShowProductForm(true);
  };

  const handleProductImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;

    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!allowed.has(file.type)) {
      setProductFormError('Please choose a JPG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setProductFormError('Image file must be 4.5 MB or smaller.');
      return;
    }

    if (productImagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(productImagePreview);
    }
    setProductImageFile(file);
    setProductImagePreview(URL.createObjectURL(file));
    setProductFormError(null);
  };

  const handleProductSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSavingProduct) return;

    const trimmedName = productName.trim();
    const numericPrice = Number(productPrice);
    const trimmedDesc = productDescription.trim();
    const numericStock = productStock.trim() === '' ? 15 : Number(productStock);

    if (trimmedName.length < 2) {
      setProductFormError('Please enter a perfume name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setProductFormError('Please enter a valid price in PKR.');
      return;
    }
    if (!Number.isInteger(numericStock) || numericStock < 0) {
      setProductFormError('Stock quantity must be 0 or a positive whole number.');
      return;
    }
    if (!editingProduct && !productImageFile) {
      setProductFormError('Please upload a product image.');
      return;
    }

    setIsSavingProduct(true);
    setProductFormError(null);
    setFeedback(null);

    try {
      let imageUrl = editingProduct?.image_url ?? '';
      let imageStoragePath: string | null | undefined = editingProduct?.image_storage_path;

      if (productImageFile) {
        const uploaded = await uploadAdminProductImage(productImageFile);
        imageUrl = uploaded.publicUrl;
        imageStoragePath = uploaded.storagePath;
      }

      if (editingProduct) {
        const updated = await updateAdminProduct(editingProduct.id, {
          name: trimmedName,
          price: Math.round(numericPrice),
          description: trimmedDesc,
          stock_count: numericStock,
          image_url: imageUrl,
          image_storage_path: imageStoragePath,
        });
        setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        setFeedback(`Product "${updated.name}" updated.`);
      } else {
        const created = await createAdminProduct({
          name: trimmedName,
          price: Math.round(numericPrice),
          description: trimmedDesc,
          stock_count: numericStock,
          image_url: imageUrl,
          image_storage_path: imageStoragePath ?? null,
        });
        setProducts((prev) => [...prev, created]);
        setFeedback(`Product "${created.name}" added and published to the storefront.`);
      }

      resetProductForm();
      setShowProductForm(false);
    } catch (err) {
      setProductFormError(
        err instanceof Error ? err.message : 'Unable to save product. Please try again.'
      );
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteProductTarget || isDeletingProduct) return;
    setIsDeletingProduct(true);
    setProductsError(null);
    setFeedback(null);

    try {
      const removedId = await deleteAdminProduct(deleteProductTarget.id);
      const removedName = deleteProductTarget.name;
      setProducts((prev) => prev.filter((p) => p.id !== removedId));
      if (editingProduct?.id === removedId) {
        resetProductForm();
        setShowProductForm(false);
      }
      setDeleteProductTarget(null);
      setFeedback(`Product "${removedName}" deleted from storefront.`);
    } catch (err) {
      setProductsError(err instanceof Error ? err.message : 'Unable to delete product.');
      setDeleteProductTarget(null);
    } finally {
      setIsDeletingProduct(false);
    }
  };

  const openOrderDetails = useCallback(
    async (order: AdminOrderRecord) => {
      setActiveOrder(order);
      setFeedback(null);
      setError(null);
      setLoadingHistory(true);
      window.scrollTo({top: 0, behavior: 'smooth'});

      try {
        const detail = await fetchAdminOrderDetail(order.id);
        setActiveOrder(detail.order);
        setCustomerHistory(detail.customer_orders);
        setCustomerSummary({
          total_orders: detail.customer_summary.total_orders,
          total_spent: detail.customer_summary.total_spent,
        });
      } catch {
        const email = order.customer_email.trim().toLowerCase();
        const matched = orders.filter(
          (entry) => entry.customer_email.trim().toLowerCase() === email
        );
        setCustomerHistory(matched.filter((entry) => entry.id !== order.id));
        setCustomerSummary({
          total_orders: matched.length,
          total_spent: matched.reduce(
            (sum, entry) =>
              entry.order_status === 'Cancelled' ? sum : sum + Number(entry.total_amount || 0),
            0
          ),
        });
      } finally {
        setLoadingHistory(false);
      }
    },
    [orders]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && deleteTarget && !isDeleting) {
        setDeleteTarget(null);
      }
      if (e.key === 'Escape' && deleteProductTarget && !isDeletingProduct) {
        setDeleteProductTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteTarget, isDeleting, deleteProductTarget, isDeletingProduct]);

  const handleStatusUpdate = async (orderId: string, nextStatus: OrderStatus) => {
    const previousOrder = orders.find((o) => o.id === orderId) ?? activeOrder;
    if (!previousOrder || previousOrder.order_status === nextStatus) return;

    setUpdatingStatus(nextStatus);
    setFeedback(null);
    setError(null);

    try {
      const updated = await updateAdminOrderStatus(orderId, nextStatus);

      setOrders((prev) => prev.map((item) => (item.id === orderId ? updated : item)));
      setActiveOrder((prev) => (prev && prev.id === orderId ? updated : prev));

      setCounts((prev) => {
        const wasCancelled = previousOrder.order_status === 'Cancelled';
        const nowCancelled = updated.order_status === 'Cancelled';
        const amt = Number(updated.total_amount || 0);
        let nextSales = prev.total_sales;
        if (wasCancelled && !nowCancelled) nextSales += amt;
        if (!wasCancelled && nowCancelled) nextSales = Math.max(0, nextSales - amt);

        return {
          ...prev,
          total_sales: nextSales,
          [previousOrder.order_status]: Math.max(0, prev[previousOrder.order_status] - 1),
          [updated.order_status]: prev[updated.order_status] + 1,
        };
      });

      setFeedback(`Order #${updated.order_number} status updated to ${updated.order_status}.`);
      void fetchAdminCustomers().then(setCustomers).catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update order status.');
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setError(null);
    setFeedback(null);

    try {
      await deleteAdminOrder(deleteTarget.id);
      const removedId = deleteTarget.id;
      const removedNumber = deleteTarget.order_number;
      const removedStatus = deleteTarget.order_status;
      const removedAmount = Number(deleteTarget.total_amount || 0);

      setOrders((prev) => prev.filter((item) => item.id !== removedId));
      setCounts((prev) => ({
        ...prev,
        total: Math.max(0, prev.total - 1),
        total_sales:
          removedStatus === 'Cancelled'
            ? prev.total_sales
            : Math.max(0, prev.total_sales - removedAmount),
        [removedStatus]: Math.max(0, prev[removedStatus] - 1),
      }));

      if (activeOrder?.id === removedId) {
        setActiveOrder(null);
      }
      setDeleteTarget(null);
      setFeedback(`Order #${removedNumber} deleted.`);
      void fetchAdminCustomers().then(setCustomers).catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete order.');
    } finally {
      setIsDeleting(false);
    }
  };

  const orderCountByEmail = useMemo(() => {
    const map = new Map<string, number>();
    for (const order of orders) {
      const key = order.customer_email.trim().toLowerCase();
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matches = orders.filter((order) => {
      if (statusFilter !== 'All' && order.order_status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        order.customer_name.toLowerCase().includes(query) ||
        order.customer_email.toLowerCase().includes(query) ||
        order.customer_phone.toLowerCase().includes(query) ||
        order.order_number.toLowerCase().includes(query)
      );
    });

    return [...matches].sort((a, b) => {
      const timeA = new Date(a.created_at).getTime();
      const timeB = new Date(b.created_at).getTime();
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });
  }, [orders, searchQuery, statusFilter, sortOrder]);

  const filteredCustomers = useMemo(() => {
    const query = customerSearch.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter(
      (c) =>
        c.customer_name.toLowerCase().includes(query) ||
        c.customer_email.toLowerCase().includes(query) ||
        c.customer_phone.toLowerCase().includes(query)
    );
  }, [customers, customerSearch]);

  const handleOpenCustomerOrders = (customerEmail: string) => {
    setActiveOrder(null);
    setActiveTab('orders');
    setStatusFilter('All');
    setSearchQuery(customerEmail);
  };

  return (
    <div className="min-h-screen bg-[#FFF8F6] text-[#3B1B24]">
      {/* Clean Velvet Rosewood Header */}
      <header className="sticky top-0 z-30 border-b border-[#E8B4BC]/25 bg-[#2D141C] text-[#FFF8F6]">
        <div className="mx-auto flex min-h-[64px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveOrder(null);
                setActiveTab('orders');
              }}
              className="font-serif text-lg sm:text-xl font-medium tracking-[0.2em] text-[#FFFDFC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              IA FRAGRANCE
            </button>
            <span aria-hidden="true" className="hidden sm:inline text-[#E8B4BC]/50">
              /
            </span>
            <span className="hidden sm:inline text-xs font-medium tracking-[0.14em] uppercase text-[#E8B4BC] whitespace-nowrap">
              Admin Panel
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F9E4EA]/25 px-3 sm:px-4 py-2 text-xs font-medium tracking-[0.1em] uppercase text-[#F9E4EA] transition-colors hover:border-[#E8B4BC] hover:text-[#E8B4BC] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Storefront</span>
            </a>

            {isAuthenticated && (
              <>
                <button
                  type="button"
                  onClick={() => void loadDashboardData(true)}
                  disabled={refreshing || loading}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#E8B4BC] px-3.5 sm:px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#2D141C] transition-colors hover:bg-[#F5D6DD] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleAdminSignOut()}
                  aria-label="Sign out of Admin"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F9E4EA]/25 px-3 py-2 text-xs font-medium tracking-[0.1em] uppercase text-[#F9E4EA] transition-colors hover:border-[#E8B4BC] hover:text-[#E8B4BC] whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {authChecking ? (
        <main className="mx-auto flex min-h-[calc(100vh-64px)] max-w-md items-center justify-center px-4 py-12">
          <div className="w-full rounded-3xl border border-[#EED8DF] bg-[#FFFDFC] p-8 text-center shadow-[0_18px_40px_-24px_rgba(145,70,92,0.2)]">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#B5536B]" aria-hidden="true" />
            <p className="mt-4 font-serif text-2xl text-[#3B1B24]">Verifying Admin Access</p>
            <p className="mt-1.5 text-xs text-[#784E5A]">Checking server authentication state...</p>
          </div>
        </main>
      ) : !isAuthenticated ? (
        <main className="mx-auto flex min-h-[calc(100vh-64px)] max-w-md items-center justify-center px-4 py-12">
          <form
            onSubmit={authMode === 'setup_required' ? handleAdminInitialSetup : handleAdminSignIn}
            className="w-full rounded-3xl border border-[#E3C1CB] bg-[#FFFDFC] p-6 sm:p-8 space-y-5 shadow-[0_22px_50px_-24px_rgba(145,70,92,0.24)]"
          >
            <div className="space-y-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E3C1CB] bg-[#FDF0F3] text-[#B5536B]">
                {authMode === 'setup_required' ? (
                  <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <Lock className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <h1 className="font-serif text-3xl font-normal text-[#3B1B24]">
                {authMode === 'setup_required' ? 'Set Up Admin Access' : 'Admin Sign In'}
              </h1>
              <p className="text-xs leading-relaxed text-[#784E5A]">
                {authMode === 'setup_required'
                  ? 'Create an initial admin password to protect customer orders, customer details, and storefront products.'
                  : 'Enter your IA Fragrance admin password to manage orders, customers, and products.'}
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-xl border border-red-800/30 bg-red-50 px-4 py-3 text-xs text-red-900"
              >
                {authError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="admin-auth-password"
                  className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                >
                  {authMode === 'setup_required' ? 'Choose Admin Password' : 'Admin Password'}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="admin-auth-password"
                    type={showAuthPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'setup_required' ? 'new-password' : 'current-password'}
                    required
                    minLength={authMode === 'setup_required' ? 8 : 1}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder={
                      authMode === 'setup_required'
                        ? 'Minimum 8 characters'
                        : 'Enter admin password'
                    }
                    className="w-full min-h-[46px] rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] pl-3.5 pr-11 py-2.5 text-sm text-[#3B1B24] focus:border-[#B5536B] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthPassword((v) => !v)}
                    aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#784E5A] hover:text-[#3B1B24] cursor-pointer"
                  >
                    {showAuthPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {authMode === 'setup_required' && (
                <div>
                  <label
                    htmlFor="admin-auth-confirm"
                    className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                  >
                    Confirm Admin Password
                  </label>
                  <input
                    id="admin-auth-confirm"
                    type={showAuthPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={authConfirmPassword}
                    onChange={(e) => setAuthConfirmPassword(e.target.value)}
                    placeholder="Re-enter admin password"
                    className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] px-3.5 py-2.5 text-sm text-[#3B1B24] focus:border-[#B5536B] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#B5536B] px-6 py-3 text-xs font-semibold tracking-[0.14em] uppercase text-white transition-colors hover:bg-[#3B1B24] disabled:opacity-60 cursor-pointer"
            >
              {authSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{authMode === 'setup_required' ? 'Saving...' : 'Signing In...'}</span>
                </>
              ) : (
                <span>
                  {authMode === 'setup_required' ? 'Save & Open Dashboard' : 'Sign In to Admin'}
                </span>
              )}
            </button>

            <p className="text-center text-[11px] leading-relaxed text-[#784E5A]">
              Sessions stay protected server-side. For Netlify production, set{' '}
              <code className="rounded bg-[#FDF0F3] px-1.5 py-0.5 text-[#3B1B24]">
                ADMIN_PASSWORD
              </code>{' '}
              in your environment variables.
            </p>
          </form>
        </main>
      ) : (
        <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Error & Feedback Banners */}
        {error && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-red-800/30 bg-red-50 px-4 py-3.5 text-sm text-red-900"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadDashboardData(true)}
              className="inline-flex min-h-[38px] items-center rounded-xl border border-red-900/30 px-4 py-1.5 text-xs font-semibold tracking-[0.1em] uppercase hover:bg-red-900 hover:text-white cursor-pointer shrink-0 self-start sm:self-auto"
            >
              Retry
            </button>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 rounded-2xl border border-[#E3C1CB] bg-[#FDF0F3] px-4 py-3 text-xs font-medium text-[#3B1B24]"
          >
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="text-[#784E5A] hover:text-[#3B1B24] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {activeOrder ? (
          <div className="space-y-6">
            {/* Back Navigation & Title Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EED8DF] pb-5">
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveOrder(null);
                    setFeedback(null);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#6E4752] hover:text-[#B5536B] cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Back to All Orders</span>
                </button>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#3B1B24] tabular-nums">
                    Order #{activeOrder.order_number}
                  </h1>
                  <span
                    className={`inline-flex items-center rounded-lg border px-3 py-1 text-xs font-semibold ${getStatusClass(
                      activeOrder.order_status
                    )}`}
                  >
                    {activeOrder.order_status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#784E5A] tabular-nums">
                  Placed on {formatDateTime(activeOrder.created_at)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setDeleteTarget(activeOrder)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-800/30 bg-[#FFFDFC] px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-red-800 transition-colors hover:bg-red-800 hover:text-white cursor-pointer self-start sm:self-auto"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete Order</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column */}
              <div className="lg:col-span-7 space-y-6">
                <section className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-5 sm:p-6">
                  <div className="flex items-center justify-between border-b border-[#EED8DF] pb-3">
                    <h2 className="text-xs font-semibold tracking-[0.14em] uppercase text-[#784E5A]">
                      Ordered Perfumes
                    </h2>
                    <span className="text-xs text-[#784E5A] tabular-nums">
                      Total Qty: {sumOrderQuantity(activeOrder)}
                    </span>
                  </div>

                  <div className="divide-y divide-[#EED8DF]">
                    {activeOrder.order_items.map((item) => (
                      <div
                        key={item.variant_id}
                        className="flex items-center justify-between gap-4 py-4"
                      >
                        <div>
                          <p className="font-serif text-xl text-[#3B1B24]">{item.product_name}</p>
                          <p className="mt-0.5 text-xs text-[#784E5A] tabular-nums">
                            {item.volume_label} · Qty: {item.quantity} × {formatCurrency(item.unit_price)}
                          </p>
                        </div>
                        <p className="text-base font-semibold text-[#3B1B24] tabular-nums">
                          {formatCurrency(item.line_total)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-2 flex items-baseline justify-between border-t border-[#EED8DF] pt-4">
                    <span className="text-sm font-semibold text-[#3B1B24]">Total Price</span>
                    <span className="font-serif text-3xl font-normal text-[#B5536B] tabular-nums">
                      {formatCurrency(activeOrder.total_amount)}
                    </span>
                  </div>
                </section>

                <section className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold tracking-[0.14em] uppercase text-[#784E5A]">
                      Update Order Status
                    </h2>
                    {updatingStatus && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#B5536B]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Saving...</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {ADMIN_ORDER_STATUSES.map((status) => {
                      const isCurrent = activeOrder.order_status === status;
                      const isSavingThis = updatingStatus === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={Boolean(updatingStatus)}
                          onClick={() => void handleStatusUpdate(activeOrder.id, status)}
                          className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                            isCurrent
                              ? 'border-[#3B1B24] bg-[#3B1B24] text-[#F9E4EA]'
                              : 'border-[#E3C1CB] bg-[#FFF8F6] text-[#3B1B24] hover:border-[#B5536B]'
                          }`}
                        >
                          {isSavingThis ? 'Updating...' : status}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* Right Column */}
              <div className="lg:col-span-5 space-y-6">
                <section className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-5 sm:p-6 space-y-4">
                  <h2 className="border-b border-[#EED8DF] pb-3 text-xs font-semibold tracking-[0.14em] uppercase text-[#784E5A]">
                    Customer Details
                  </h2>

                  <dl className="space-y-4 text-sm">
                    <div className="flex items-start gap-3">
                      <User className="h-4 w-4 mt-0.5 text-[#B5536B] shrink-0" aria-hidden="true" />
                      <div>
                        <dt className="text-[11px] uppercase tracking-[0.1em] text-[#784E5A]">
                          Full Name
                        </dt>
                        <dd className="mt-0.5 font-semibold text-[#3B1B24]">
                          {activeOrder.customer_name}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Mail className="h-4 w-4 mt-0.5 text-[#B5536B] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <dt className="text-[11px] uppercase tracking-[0.1em] text-[#784E5A]">
                          Email / Gmail
                        </dt>
                        <dd className="mt-0.5 break-all">
                          <a
                            href={`mailto:${activeOrder.customer_email}`}
                            className="text-[#3B1B24] underline decoration-[#E3C1CB] underline-offset-4 hover:text-[#B5536B]"
                          >
                            {activeOrder.customer_email}
                          </a>
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Phone className="h-4 w-4 mt-0.5 text-[#B5536B] shrink-0" aria-hidden="true" />
                      <div>
                        <dt className="text-[11px] uppercase tracking-[0.1em] text-[#784E5A]">
                          Phone Number
                        </dt>
                        <dd className="mt-0.5 tabular-nums">
                          <a
                            href={`tel:${activeOrder.customer_phone}`}
                            className="text-[#3B1B24] underline decoration-[#E3C1CB] underline-offset-4 hover:text-[#B5536B]"
                          >
                            {activeOrder.customer_phone}
                          </a>
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <MapPin className="h-4 w-4 mt-0.5 text-[#B5536B] shrink-0" aria-hidden="true" />
                      <div>
                        <dt className="text-[11px] uppercase tracking-[0.1em] text-[#784E5A]">
                          Delivery Address
                        </dt>
                        <dd className="mt-0.5 leading-relaxed text-[#3B1B24]">
                          {activeOrder.customer_address}
                        </dd>
                      </div>
                    </div>

                    <div className="border-t border-[#EED8DF] pt-3">
                      <dt className="text-[11px] uppercase tracking-[0.1em] text-[#784E5A]">
                        Customer Notes
                      </dt>
                      <dd className="mt-1 text-sm text-[#5C3641]">
                        {activeOrder.customer_notes ? activeOrder.customer_notes : 'No notes provided'}
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#EED8DF] pb-3">
                    <h2 className="text-xs font-semibold tracking-[0.14em] uppercase text-[#784E5A]">
                      Previous Orders from Customer
                    </h2>
                    {customerSummary && (
                      <span className="text-xs text-[#784E5A] tabular-nums">
                        {customerSummary.total_orders}{' '}
                        {customerSummary.total_orders === 1 ? 'order' : 'orders'} ·{' '}
                        {formatCurrency(customerSummary.total_spent)}
                      </span>
                    )}
                  </div>

                  {loadingHistory ? (
                    <div className="space-y-2.5">
                      <div className="h-12 animate-pulse rounded-xl bg-[#FDF0F3]" />
                      <div className="h-12 animate-pulse rounded-xl bg-[#FDF0F3]" />
                    </div>
                  ) : customerHistory.length === 0 ? (
                    <p className="text-xs text-[#784E5A]">
                      This is the first recorded order from {activeOrder.customer_name}.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EED8DF]">
                      {customerHistory.map((prevOrder) => (
                        <li key={prevOrder.id}>
                          <button
                            type="button"
                            onClick={() => void openOrderDetails(prevOrder)}
                            className="flex w-full items-center justify-between gap-3 py-3 text-left rounded-xl transition-colors hover:bg-[#FDF0F3] px-2 -mx-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-[#3B1B24] tabular-nums">
                                  #{prevOrder.order_number}
                                </span>
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getStatusClass(
                                    prevOrder.order_status
                                  )}`}
                                >
                                  {prevOrder.order_status}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-[#784E5A] truncate">
                                {formatDateShort(prevOrder.created_at)} ·{' '}
                                {prevOrder.order_items
                                  .map((i) => `${i.product_name} ×${i.quantity}`)
                                  .join(', ')}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-sm font-semibold text-[#3B1B24] tabular-nums">
                                {formatCurrency(prevOrder.total_amount)}
                              </span>
                              <ChevronRight className="h-4 w-4 text-[#784E5A]" aria-hidden="true" />
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top Summary Metrics */}
            <section
              aria-label="Dashboard Summary"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4"
            >
              {[
                {label: 'Total Orders', value: loading ? '—' : String(counts.total)},
                {label: 'Pending Orders', value: loading ? '—' : String(counts.Pending)},
                {label: 'Confirmed Orders', value: loading ? '—' : String(counts.Confirmed)},
                {label: 'Delivered Orders', value: loading ? '—' : String(counts.Delivered)},
                {
                  label: 'Total Sales',
                  value: loading ? '—' : formatCurrency(counts.total_sales),
                  accent: true,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`rounded-2xl border p-4 sm:p-5 ${
                    stat.accent
                      ? 'col-span-2 sm:col-span-1 border-[#E8B4BC]/60 bg-[#3E1D27] text-[#FFF8F6]'
                      : 'border-[#EED8DF] bg-[#FFFDFC] text-[#3B1B24]'
                  }`}
                >
                  <p
                    className={`text-[11px] font-semibold tracking-[0.14em] uppercase ${
                      stat.accent ? 'text-[#E8B4BC]' : 'text-[#B5536B]'
                    }`}
                  >
                    {stat.label}
                  </p>
                  <p className="mt-2 font-serif text-3xl font-normal tabular-nums">{stat.value}</p>
                </div>
              ))}
            </section>

            {/* Simple 3-Tab Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EED8DF]">
              <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className={`inline-flex min-h-[44px] items-center gap-2 border-b-2 px-3.5 sm:px-4 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === 'orders'
                      ? 'border-[#B5536B] text-[#3B1B24]'
                      : 'border-transparent text-[#784E5A] hover:text-[#3B1B24]'
                  }`}
                >
                  <Package className="h-4 w-4" aria-hidden="true" />
                  <span>Orders ({counts.total})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('customers')}
                  className={`inline-flex min-h-[44px] items-center gap-2 border-b-2 px-3.5 sm:px-4 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === 'customers'
                      ? 'border-[#B5536B] text-[#3B1B24]'
                      : 'border-transparent text-[#784E5A] hover:text-[#3B1B24]'
                  }`}
                >
                  <Users className="h-4 w-4" aria-hidden="true" />
                  <span>Customers ({customers.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('products')}
                  className={`inline-flex min-h-[44px] items-center gap-2 border-b-2 px-3.5 sm:px-4 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === 'products'
                      ? 'border-[#B5536B] text-[#3B1B24]'
                      : 'border-transparent text-[#784E5A] hover:text-[#3B1B24]'
                  }`}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Products ({products.length})</span>
                </button>
              </div>

              <button
                type="button"
                onClick={openAddProductForm}
                className="mb-1.5 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#B5536B] px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-white transition-colors hover:bg-[#3B1B24] whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Product</span>
              </button>
            </div>

            {activeTab === 'orders' ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-4 space-y-3.5">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#784E5A]"
                        aria-hidden="true"
                      />
                      <label htmlFor="admin-search-orders" className="sr-only">
                        Search orders by customer name, phone, email, or order ID
                      </label>
                      <input
                        id="admin-search-orders"
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by customer name, phone, email, or order ID..."
                        className="w-full min-h-[44px] rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] pl-10 pr-4 py-2 text-sm text-[#3B1B24] placeholder:text-[#784E5A] focus:border-[#B5536B] focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] px-4 py-2 text-xs font-semibold tracking-[0.1em] uppercase text-[#3B1B24] hover:border-[#B5536B] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ArrowDownUp className="h-3.5 w-3.5 text-[#B5536B]" aria-hidden="true" />
                      <span>{sortOrder === 'newest' ? 'Newest First' : 'Oldest First'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(['All', ...ADMIN_ORDER_STATUSES] as const).map((status) => {
                      const active = statusFilter === status;
                      const count = status === 'All' ? counts.total : counts[status];
                      return (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setStatusFilter(status)}
                          className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'border-[#3B1B24] bg-[#3B1B24] text-[#FFF8F6]'
                              : 'border-[#EED8DF] bg-[#FFF8F6] text-[#5C3641] hover:border-[#B5536B]'
                          }`}
                        >
                          {status} ({count})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {loading ? (
                  <div className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-5 space-y-3">
                    {[1, 2, 3, 4].map((row) => (
                      <div key={row} className="h-12 w-full animate-pulse rounded-xl bg-[#FDF0F3]" />
                    ))}
                  </div>
                ) : filteredOrders.length === 0 ? (
                  <div className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] px-6 py-14 text-center">
                    <p className="font-serif text-2xl text-[#3B1B24]">
                      {orders.length === 0 ? 'No Orders Yet' : 'No Matching Orders'}
                    </p>
                    <p className="mt-2 mx-auto max-w-md text-sm text-[#784E5A]">
                      {orders.length === 0
                        ? 'Orders submitted from the IA Fragrance checkout will appear here automatically.'
                        : 'Try clearing your search or choosing another order status.'}
                    </p>
                    {(searchQuery || statusFilter !== 'All') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setStatusFilter('All');
                        }}
                        className="mt-5 min-h-[42px] rounded-xl border border-[#B5536B] bg-[#FDF0F3] px-5 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] hover:bg-[#B5536B] hover:text-white cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="hidden md:block overflow-x-auto rounded-2xl border border-[#EED8DF] bg-[#FFFDFC]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#EED8DF] bg-[#FDF0F3] text-[11px] font-semibold tracking-[0.14em] uppercase text-[#5C3641]">
                            <th className="px-4 py-3.5">Order ID</th>
                            <th className="px-4 py-3.5">Customer Name</th>
                            <th className="px-4 py-3.5">Date</th>
                            <th className="px-4 py-3.5 text-right">Total Amount</th>
                            <th className="px-4 py-3.5">Status</th>
                            <th className="px-4 py-3.5 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EED8DF] text-sm">
                          {filteredOrders.map((order) => {
                            const emailCount =
                              orderCountByEmail.get(order.customer_email.trim().toLowerCase()) ?? 1;
                            return (
                              <tr
                                key={order.id}
                                onClick={() => void openOrderDetails(order)}
                                className="transition-colors hover:bg-[#FDF0F3]/60 cursor-pointer"
                              >
                                <td className="px-4 py-3.5 font-semibold text-[#3B1B24] tabular-nums whitespace-nowrap">
                                  #{order.order_number}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span className="font-medium text-[#3B1B24]">
                                    {order.customer_name}
                                  </span>
                                  {emailCount > 1 && (
                                    <span className="ml-2 text-xs text-[#B5536B] tabular-nums">
                                      ({emailCount} orders)
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 text-xs text-[#784E5A] tabular-nums whitespace-nowrap">
                                  {formatDateTime(order.created_at)}
                                </td>
                                <td className="px-4 py-3.5 text-right font-semibold text-[#3B1B24] tabular-nums whitespace-nowrap">
                                  {formatCurrency(order.total_amount)}
                                </td>
                                <td className="px-4 py-3.5 whitespace-nowrap">
                                  <span
                                    className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold ${getStatusClass(
                                      order.order_status
                                    )}`}
                                  >
                                    {order.order_status}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void openOrderDetails(order);
                                    }}
                                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] px-3 text-xs font-semibold text-[#3B1B24] hover:border-[#B5536B] cursor-pointer"
                                  >
                                    <span>Open Order</span>
                                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 md:hidden">
                      {filteredOrders.map((order) => (
                        <article
                          key={order.id}
                          className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-[#3B1B24] tabular-nums">
                                #{order.order_number}
                              </p>
                              <p className="mt-0.5 text-sm font-medium text-[#3B1B24]">
                                {order.customer_name}
                              </p>
                              <p className="mt-0.5 text-xs text-[#784E5A] tabular-nums">
                                {formatDateTime(order.created_at)}
                              </p>
                            </div>

                            <div className="text-right">
                              <p className="font-serif text-2xl text-[#B5536B] tabular-nums">
                                {formatCurrency(order.total_amount)}
                              </p>
                              <span
                                className={`mt-1 inline-flex rounded-lg border px-2.5 py-0.5 text-xs font-semibold ${getStatusClass(
                                  order.order_status
                                )}`}
                              >
                                {order.order_status}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => void openOrderDetails(order)}
                            className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B5536B] bg-[#FDF0F3] px-4 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] hover:bg-[#B5536B] hover:text-white cursor-pointer"
                          >
                            <span>View Order Details</span>
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : activeTab === 'customers' ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-4">
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#784E5A]"
                      aria-hidden="true"
                    />
                    <label htmlFor="admin-search-customers" className="sr-only">
                      Search saved customers by name, phone, or email
                    </label>
                    <input
                      id="admin-search-customers"
                      type="search"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search customers by name, phone, or email..."
                      className="w-full min-h-[44px] rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] pl-10 pr-4 py-2 text-sm text-[#3B1B24] placeholder:text-[#784E5A] focus:border-[#B5536B] focus:outline-none"
                    />
                  </div>
                </div>

                {loading ? (
                  <div className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-5 space-y-3">
                    {[1, 2, 3].map((row) => (
                      <div key={row} className="h-12 w-full animate-pulse rounded-xl bg-[#FDF0F3]" />
                    ))}
                  </div>
                ) : filteredCustomers.length === 0 ? (
                  <div className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] px-6 py-14 text-center">
                    <p className="font-serif text-2xl text-[#3B1B24]">No Customer Records Yet</p>
                    <p className="mt-2 mx-auto max-w-md text-sm text-[#784E5A]">
                      Customer profiles are saved automatically in Supabase whenever an order is submitted.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="hidden md:block overflow-x-auto rounded-2xl border border-[#EED8DF] bg-[#FFFDFC]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#EED8DF] bg-[#FDF0F3] text-[11px] font-semibold tracking-[0.14em] uppercase text-[#5C3641]">
                            <th className="px-4 py-3.5">Customer Name</th>
                            <th className="px-4 py-3.5">Email</th>
                            <th className="px-4 py-3.5">Phone</th>
                            <th className="px-4 py-3.5 text-right">Orders</th>
                            <th className="px-4 py-3.5 text-right">Total Spent</th>
                            <th className="px-4 py-3.5">Last Order</th>
                            <th className="px-4 py-3.5 text-right">History</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EED8DF] text-sm">
                          {filteredCustomers.map((customer) => (
                            <tr
                              key={customer.customer_email}
                              className="transition-colors hover:bg-[#FDF0F3]/60"
                            >
                              <td className="px-4 py-3.5 font-medium text-[#3B1B24]">
                                {customer.customer_name}
                              </td>
                              <td className="px-4 py-3.5 text-xs text-[#5C3641] break-all">
                                {customer.customer_email}
                              </td>
                              <td className="px-4 py-3.5 text-xs text-[#5C3641] tabular-nums whitespace-nowrap">
                                {customer.customer_phone}
                              </td>
                              <td className="px-4 py-3.5 text-right font-medium tabular-nums">
                                {customer.total_orders}
                              </td>
                              <td className="px-4 py-3.5 text-right font-semibold text-[#B5536B] tabular-nums">
                                {formatCurrency(customer.total_spent)}
                              </td>
                              <td className="px-4 py-3.5 text-xs text-[#784E5A] tabular-nums whitespace-nowrap">
                                {formatDateShort(customer.last_order_at)}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleOpenCustomerOrders(customer.customer_email)}
                                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] px-3 text-xs font-semibold text-[#3B1B24] hover:border-[#B5536B] cursor-pointer"
                                >
                                  <span>View Orders</span>
                                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 md:hidden">
                      {filteredCustomers.map((customer) => (
                        <article
                          key={customer.customer_email}
                          className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#3B1B24]">
                                {customer.customer_name}
                              </p>
                              <p className="mt-0.5 text-xs text-[#5C3641] break-all">
                                {customer.customer_email}
                              </p>
                              <p className="mt-0.5 text-xs text-[#784E5A] tabular-nums">
                                {customer.customer_phone}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-serif text-xl text-[#B5536B] tabular-nums">
                                {formatCurrency(customer.total_spent)}
                              </p>
                              <p className="text-xs text-[#784E5A] tabular-nums">
                                {customer.total_orders}{' '}
                                {customer.total_orders === 1 ? 'order' : 'orders'}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenCustomerOrders(customer.customer_email)}
                            className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#B5536B] bg-[#FDF0F3] px-4 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] cursor-pointer"
                          >
                            <span>View Customer Orders</span>
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              /* Products Management View */
              <div className="space-y-6">
                {productsError && (
                  <div
                    role="alert"
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-red-800/30 bg-red-50 px-4 py-3.5 text-sm text-red-900"
                  >
                    <span>{productsError}</span>
                    <button
                      type="button"
                      onClick={() => void loadProductsData()}
                      className="inline-flex min-h-[38px] items-center rounded-xl border border-red-900/30 px-4 py-1.5 text-xs font-semibold tracking-[0.1em] uppercase hover:bg-red-900 hover:text-white cursor-pointer shrink-0 self-start sm:self-auto"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {showProductForm && (
                  <form
                    onSubmit={handleProductSubmit}
                    className="rounded-3xl border border-[#E3C1CB] bg-[#FFFDFC] p-5 sm:p-7 space-y-5 shadow-[0_18px_40px_-24px_rgba(145,70,92,0.18)]"
                  >
                    <div className="flex items-center justify-between gap-4 border-b border-[#EED8DF] pb-4">
                      <div>
                        <h2 className="font-serif text-2xl text-[#3B1B24]">
                          {editingProduct ? `Edit "${editingProduct.name}"` : 'Add New Perfume'}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#784E5A]">
                          New perfumes publish directly to the public IA Fragrance storefront.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          resetProductForm();
                          setShowProductForm(false);
                        }}
                        aria-label="Close product form"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#784E5A] hover:bg-[#FDF0F3] hover:text-[#3B1B24] cursor-pointer"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    {productFormError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-800/30 bg-red-50 px-4 py-3 text-xs text-red-900"
                      >
                        {productFormError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                      <div className="md:col-span-7 space-y-4">
                        <div>
                          <label
                            htmlFor="admin-product-name"
                            className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                          >
                            Perfume Name <span aria-hidden="true">*</span>
                          </label>
                          <input
                            id="admin-product-name"
                            type="text"
                            required
                            value={productName}
                            onChange={(e) => setProductName(e.target.value)}
                            placeholder="e.g. Velvet Oud Rose"
                            className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] px-3.5 py-2.5 text-sm text-[#3B1B24] focus:border-[#B5536B] focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label
                              htmlFor="admin-product-price"
                              className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                            >
                              Price in PKR <span aria-hidden="true">*</span>
                            </label>
                            <input
                              id="admin-product-price"
                              type="number"
                              min={1}
                              step={1}
                              required
                              value={productPrice}
                              onChange={(e) => setProductPrice(e.target.value)}
                              placeholder="2199"
                              className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] px-3.5 py-2.5 text-sm text-[#3B1B24] tabular-nums focus:border-[#B5536B] focus:outline-none"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="admin-product-stock"
                              className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                            >
                              Stock Quantity (Optional)
                            </label>
                            <input
                              id="admin-product-stock"
                              type="number"
                              min={0}
                              step={1}
                              value={productStock}
                              onChange={(e) => setProductStock(e.target.value)}
                              placeholder="15"
                              className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] px-3.5 py-2.5 text-sm text-[#3B1B24] tabular-nums focus:border-[#B5536B] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="admin-product-desc"
                            className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                          >
                            Product Description (Optional)
                          </label>
                          <textarea
                            id="admin-product-desc"
                            rows={3}
                            value={productDescription}
                            onChange={(e) => setProductDescription(e.target.value)}
                            placeholder="Describe the fragrance notes, longevity, and mood..."
                            className="mt-1.5 w-full rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] px-3.5 py-2.5 text-sm text-[#3B1B24] focus:border-[#B5536B] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="md:col-span-5 space-y-3">
                        <label
                          htmlFor="admin-product-image"
                          className="block text-xs font-semibold tracking-[0.1em] uppercase text-[#5C3641]"
                        >
                          Product Image {!editingProduct && <span aria-hidden="true">*</span>}
                        </label>

                        <label
                          htmlFor="admin-product-image"
                          className="group relative flex aspect-square w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[#E3C1CB] bg-[#FDF0F3] text-center transition-colors hover:border-[#B5536B]"
                        >
                          {productImagePreview ? (
                            <>
                              <img
                                src={productImagePreview}
                                alt="Selected perfume preview"
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute inset-x-3 bottom-3 rounded-xl bg-[#2D141C]/80 px-3 py-2 text-xs font-semibold text-white backdrop-blur-sm">
                                Click to Change Image
                              </span>
                            </>
                          ) : (
                            <div className="p-6 space-y-2">
                              <ImagePlus
                                className="mx-auto h-8 w-8 text-[#B5536B]"
                                aria-hidden="true"
                              />
                              <p className="text-xs font-semibold text-[#3B1B24]">
                                Upload Perfume Photo
                              </p>
                              <p className="text-[11px] text-[#784E5A]">
                                JPG, PNG, or WebP up to 4.5 MB
                              </p>
                            </div>
                          )}
                          <input
                            id="admin-product-image"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleProductImageChange}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#EED8DF] pt-4">
                      <button
                        type="button"
                        disabled={isSavingProduct}
                        onClick={() => {
                          resetProductForm();
                          setShowProductForm(false);
                        }}
                        className="min-h-[44px] rounded-xl border border-[#D8B4BF] bg-[#FFF8F6] px-5 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] hover:border-[#3B1B24] disabled:opacity-50 cursor-pointer"
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        disabled={isSavingProduct}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B5536B] px-6 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase text-white transition-colors hover:bg-[#3B1B24] disabled:opacity-60 cursor-pointer"
                      >
                        {isSavingProduct ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            <span>Saving...</span>
                          </>
                        ) : (
                          <span>{editingProduct ? 'Save Changes' : 'Add Product'}</span>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {productsLoading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[1, 2].map((card) => (
                      <div
                        key={card}
                        className="h-44 animate-pulse rounded-2xl border border-[#EED8DF] bg-[#FFFDFC]"
                      />
                    ))}
                  </div>
                ) : products.length === 0 ? (
                  <div className="rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] px-6 py-14 text-center">
                    <p className="font-serif text-2xl text-[#3B1B24]">No Products in Supabase</p>
                    <p className="mt-2 mx-auto max-w-md text-sm text-[#784E5A]">
                      Click Add Product above to publish a perfume directly to your IA Fragrance storefront.
                    </p>
                    <button
                      type="button"
                      onClick={openAddProductForm}
                      className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B5536B] px-5 py-2.5 text-xs font-semibold tracking-[0.12em] uppercase text-white hover:bg-[#3B1B24] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add Product</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {products.map((product) => (
                      <article
                        key={product.id}
                        className="flex flex-col sm:flex-row gap-4 rounded-2xl border border-[#EED8DF] bg-[#FFFDFC] p-4 shadow-[0_12px_28px_-20px_rgba(145,70,92,0.18)]"
                      >
                        <div className="h-32 w-full sm:w-32 shrink-0 overflow-hidden rounded-xl bg-[#FDF0F3] border border-[#EED8DF]">
                          <img
                            src={product.image_url}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="flex flex-1 flex-col justify-between min-w-0">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-serif text-xl text-[#3B1B24] truncate">
                                {product.name}
                              </h3>
                              <span className="font-serif text-lg font-medium text-[#B5536B] tabular-nums shrink-0">
                                {formatCurrency(product.price)}
                              </span>
                            </div>

                            <p className="mt-1 text-xs text-[#784E5A] tabular-nums">
                              {product.volume_label || '50 ml'} ·{' '}
                              <span className="font-semibold text-[#3B1B24]">
                                {product.stock_count > 0
                                  ? `${product.stock_count} in stock`
                                  : 'Out of Stock'}
                              </span>
                            </p>

                            {product.description && (
                              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5C3641]">
                                {product.description}
                              </p>
                            )}
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-[#EED8DF]">
                            <button
                              type="button"
                              onClick={() => openEditProductForm(product)}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E3C1CB] bg-[#FFF8F6] px-3.5 py-1.5 text-xs font-semibold text-[#3B1B24] hover:border-[#B5536B] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5 text-[#B5536B]" aria-hidden="true" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteProductTarget(product)}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-800/25 bg-[#FFFDFC] px-3.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-800 hover:text-white cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          aria-describedby="delete-confirm-desc"
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
        >
          <div
            onClick={() => {
              if (!isDeleting) setDeleteTarget(null);
            }}
            className="fixed inset-0 bg-[#2D141C]/75 backdrop-blur-sm"
          />

          <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#E3C1CB] bg-[#FFF8F6] p-6 text-[#3B1B24] shadow-2xl">
            <h2 id="delete-confirm-title" className="font-serif text-2xl text-[#3B1B24]">
              Delete Order #{deleteTarget.order_number}?
            </h2>
            <p id="delete-confirm-desc" className="mt-3 text-sm leading-relaxed text-[#5C3641]">
              This will permanently remove the order for{' '}
              <span className="font-semibold text-[#3B1B24]">{deleteTarget.customer_name}</span> (
              {formatCurrency(deleteTarget.total_amount)}) from Supabase. This cannot be undone.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] rounded-xl border border-[#D8B4BF] bg-[#FFFDFC] px-5 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] hover:border-[#3B1B24] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-800 px-5 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-white transition-colors hover:bg-red-900 disabled:opacity-60 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Confirm Delete</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Product Confirmation Dialog */}
      {deleteProductTarget && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-product-title"
          aria-describedby="delete-product-desc"
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
        >
          <div
            onClick={() => {
              if (!isDeletingProduct) setDeleteProductTarget(null);
            }}
            className="fixed inset-0 bg-[#2D141C]/75 backdrop-blur-sm"
          />

          <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#E3C1CB] bg-[#FFF8F6] p-6 text-[#3B1B24] shadow-2xl">
            <h2 id="delete-product-title" className="font-serif text-2xl text-[#3B1B24]">
              Delete &ldquo;{deleteProductTarget.name}&rdquo;?
            </h2>
            <p id="delete-product-desc" className="mt-3 text-sm leading-relaxed text-[#5C3641]">
              This will remove{' '}
              <span className="font-semibold text-[#3B1B24]">{deleteProductTarget.name}</span> (
              {formatCurrency(deleteProductTarget.price)}) from your storefront and Supabase database.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeletingProduct}
                onClick={() => setDeleteProductTarget(null)}
                className="min-h-[44px] rounded-xl border border-[#D8B4BF] bg-[#FFFDFC] px-5 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-[#3B1B24] hover:border-[#3B1B24] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingProduct}
                onClick={() => void handleConfirmDeleteProduct()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-800 px-5 py-2 text-xs font-semibold tracking-[0.12em] uppercase text-white transition-colors hover:bg-red-900 disabled:opacity-60 cursor-pointer"
              >
                {isDeletingProduct ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Confirm Delete</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
