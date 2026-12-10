import uuid
from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.shop import OrderOut

CFG = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)

OrderStatus = Literal["pending", "paid", "processing", "shipped", "delivered", "cancelled"]


class CustomerRef(BaseModel):
    model_config = CFG
    id: uuid.UUID
    full_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None


class AdminOrderSummary(BaseModel):
    model_config = CFG
    id: uuid.UUID
    status: str
    total: int
    currency: str
    payment_method: str
    payment_status: str
    item_count: int
    created_at: datetime
    customer: CustomerRef


class AdminOrderPage(BaseModel):
    model_config = CFG
    items: List[AdminOrderSummary]
    total: int
    page: int
    page_size: int
    pages: int


class AdminOrderOut(OrderOut):
    customer: CustomerRef
    next_statuses: List[str] = Field(default=[], description="Statuses this order may move to right now")


class OrderStatusIn(BaseModel):
    status: OrderStatus
    note: Optional[str] = Field(default=None, max_length=500)


class AdminUserOut(BaseModel):
    model_config = CFG
    id: uuid.UUID
    full_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    role_name: str
    is_active: bool
    created_at: datetime
    order_count: int = 0
    total_spent: int = Field(default=0, description="Minor units, confirmed (non-cancelled, paid or COD-processed) orders")


class AdminUserPage(BaseModel):
    model_config = CFG
    items: List[AdminUserOut]
    total: int
    page: int
    page_size: int
    pages: int


class UserActiveIn(BaseModel):
    is_active: bool


class StatusCount(BaseModel):
    model_config = CFG
    status: str
    count: int


class DayRevenue(BaseModel):
    model_config = CFG
    date: str
    revenue: int
    orders: int


class LowStockProduct(BaseModel):
    model_config = CFG
    id: uuid.UUID
    name: str
    sku: str
    stock: int


class OverviewOut(BaseModel):
    model_config = CFG
    revenue: int = Field(description="Total of confirmed orders (paid, processing, shipped, delivered)")
    revenue_30d: int
    orders_total: int
    orders_pending: int
    customers: int
    products_active: int
    by_status: List[StatusCount]
    last_7_days: List[DayRevenue]
    low_stock: List[LowStockProduct]
    recent_orders: List[AdminOrderSummary]
