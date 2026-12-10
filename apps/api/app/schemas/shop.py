import uuid
from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.catalog import ProductOut

CFG = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)


# ---- cart ----------------------------------------------------------------------------------------
class CartItemIn(BaseModel):
    product_id: uuid.UUID
    quantity: int = Field(default=1, ge=1, le=100)


class CartQuantityIn(BaseModel):
    quantity: int = Field(ge=1, le=100)


class CartLineOut(BaseModel):
    model_config = CFG
    product_id: uuid.UUID
    name: str
    slug: str
    sku: str
    image_url: Optional[str] = None
    unit_price: int = Field(description="Current effective price (sale price if any)")
    original_price: int
    quantity: int
    stock: int
    line_total: int
    available: bool = Field(description="False when the product is inactive or lacks the requested stock")
    issue: Optional[str] = None


class CartOut(BaseModel):
    model_config = CFG
    items: List[CartLineOut]
    item_count: int
    subtotal: int
    has_issues: bool


# ---- wishlist ------------------------------------------------------------------------------------
class WishlistOut(BaseModel):
    model_config = CFG
    items: List[ProductOut]
    product_ids: List[uuid.UUID]


# ---- addresses -----------------------------------------------------------------------------------
class AddressIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=30)
    line1: str = Field(min_length=1, max_length=255)
    line2: Optional[str] = Field(default=None, max_length=255)
    city: str = Field(min_length=1, max_length=100)
    state: Optional[str] = Field(default=None, max_length=100)
    postal_code: str = Field(min_length=3, max_length=20)
    country: str = Field(default="IN", min_length=2, max_length=2)
    is_default: bool = False


class AddressOut(BaseModel):
    model_config = CFG
    id: uuid.UUID
    full_name: str
    phone: Optional[str] = None
    line1: str
    line2: Optional[str] = None
    city: str
    state: Optional[str] = None
    postal_code: str
    country: str
    is_default: bool


# ---- checkout / orders ---------------------------------------------------------------------------
PaymentMethod = Literal["cod", "stripe"]


class CheckoutConfigOut(BaseModel):
    model_config = CFG
    currency: str
    stripe_enabled: bool
    shipping_flat: int
    free_shipping_above: int


class QuoteIn(BaseModel):
    coupon_code: Optional[str] = Field(default=None, max_length=40)


class QuoteOut(BaseModel):
    model_config = CFG
    subtotal: int
    discount: int
    shipping: int
    total: int
    coupon_code: Optional[str] = None


class CouponOfferOut(BaseModel):
    """A coupon a customer can use right now (the code is the only thing they need to type)."""
    model_config = CFG
    code: str
    discount_type: str = Field(description="percent | fixed")
    value: int = Field(description="Percent (0-100) or minor currency units")
    min_order: int
    expires_at: Optional[datetime] = None


class PlaceOrderIn(BaseModel):
    address_id: uuid.UUID
    payment_method: PaymentMethod
    coupon_code: Optional[str] = Field(default=None, max_length=40)


class OrderItemOut(BaseModel):
    model_config = CFG
    id: uuid.UUID
    product_id: Optional[uuid.UUID] = None
    name: str
    sku: str
    image_url: Optional[str] = None
    unit_price: int
    quantity: int


class OrderEventOut(BaseModel):
    model_config = CFG
    id: uuid.UUID
    status: str
    note: Optional[str] = None
    created_at: datetime


class AddressSnapshot(BaseModel):
    model_config = ConfigDict(extra="ignore", json_schema_serialization_defaults_required=True)
    full_name: str
    phone: Optional[str] = None
    line1: str
    line2: Optional[str] = None
    city: str
    state: Optional[str] = None
    postal_code: str
    country: str


class OrderOut(BaseModel):
    model_config = CFG
    id: uuid.UUID
    status: str
    subtotal: int
    discount: int
    shipping: int
    total: int
    currency: str
    coupon_code: Optional[str] = None
    payment_method: str
    payment_status: str = Field(default="pending", description="pending | succeeded | failed | refunded")
    address: AddressSnapshot
    created_at: datetime
    items: List[OrderItemOut]
    events: List[OrderEventOut]


class OrderSummary(BaseModel):
    model_config = CFG
    id: uuid.UUID
    status: str
    total: int
    currency: str
    payment_method: str
    item_count: int
    created_at: datetime
    preview_image: Optional[str] = None


class OrderPage(BaseModel):
    model_config = CFG
    items: List[OrderSummary]
    total: int
    page: int
    page_size: int
    pages: int


class PlacedOrderOut(BaseModel):
    model_config = CFG
    order: OrderOut
    payment_url: Optional[str] = Field(default=None, description="Stripe Checkout URL to redirect to (stripe orders only)")
