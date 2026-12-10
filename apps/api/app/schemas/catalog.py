import uuid
from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class CategoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    parent_id: Optional[uuid.UUID] = None
    image_url: Optional[str] = Field(default=None, max_length=500)
    is_active: bool = True


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)
    id: uuid.UUID
    name: str
    slug: str
    image_url: Optional[str] = None
    parent_id: Optional[uuid.UUID] = None
    is_active: bool
    product_count: int = Field(default=0, description="Active products directly in this category")


class ImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)
    id: uuid.UUID
    url: str
    position: int


class CategoryRef(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)
    id: uuid.UUID
    name: str
    slug: str


class ProductIn(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    sku: Optional[str] = Field(default=None, max_length=64, description="Product code. Leave blank to generate one")
    description: Optional[str] = None
    price: int = Field(ge=0, description="Minor units (e.g. paise/cents)")
    discount_price: Optional[int] = Field(default=None, ge=0, description="Sale price in minor units; must be below price")
    stock: int = Field(default=0, ge=0)
    category_id: Optional[uuid.UUID] = None
    is_active: bool = True
    is_featured: bool = False

    @field_validator("sku")
    @classmethod
    def _blank_sku_means_auto(cls, v):
        return (v or "").strip() or None

    @model_validator(mode="after")
    def _discount_below_price(self):
        if self.discount_price is not None and self.discount_price >= self.price:
            raise ValueError("discount_price must be lower than price")
        return self


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)
    id: uuid.UUID
    name: str
    slug: str
    sku: str
    description: Optional[str] = None
    price: int
    discount_price: Optional[int] = None
    stock: int
    category: Optional[CategoryRef] = None
    is_active: bool
    is_featured: bool
    sold_count: int
    created_at: datetime
    images: List[ImageOut] = []


class ProductPage(BaseModel):
    model_config = ConfigDict(json_schema_serialization_defaults_required=True)
    items: List[ProductOut]
    total: int
    page: int
    page_size: int
    pages: int


ProductSort = Literal["newest", "price_asc", "price_desc", "popular", "name"]
