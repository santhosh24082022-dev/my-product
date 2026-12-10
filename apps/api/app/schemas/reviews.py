import uuid
from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CFG = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    title: Optional[str] = Field(default=None, max_length=150)
    comment: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("title", "comment")
    @classmethod
    def _blank_is_none(cls, v):
        return v.strip() or None if v else None


class ReviewOut(BaseModel):
    model_config = CFG
    id: uuid.UUID
    rating: int
    title: Optional[str] = None
    comment: Optional[str] = None
    author: str = Field(description="First name and last initial, e.g. 'Asha R.'")
    created_at: datetime


class ReviewPage(BaseModel):
    model_config = CFG
    items: List[ReviewOut]
    total: int
    page: int
    pages: int
    average: float = Field(description="0 when there are no reviews")
    distribution: List[int] = Field(description="Counts for 1, 2, 3, 4 and 5 stars, in that order")


class MyReviewOut(BaseModel):
    model_config = CFG
    can_review: bool = Field(description="True once the customer has received this product")
    review: Optional[ReviewOut] = None


class AdminReviewOut(ReviewOut):
    product_id: uuid.UUID
    product_name: str
    user_id: uuid.UUID


class AdminReviewPage(BaseModel):
    model_config = CFG
    items: List[AdminReviewOut]
    total: int
    page: int
    pages: int


class CouponBase(BaseModel):
    discount_type: Literal["percent", "fixed"]
    value: int = Field(gt=0, description="Percent (1-100) or minor units for a fixed amount")
    min_order: int = Field(default=0, ge=0, description="Minimum subtotal in minor units")
    max_uses: Optional[int] = Field(default=None, ge=1)
    expires_at: Optional[datetime] = None
    is_active: bool = True

    @model_validator(mode="after")
    def _percent_range(self):
        if self.discount_type == "percent" and self.value > 100:
            raise ValueError("A percentage discount can't exceed 100")
        return self


class CouponCreate(CouponBase):
    code: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_-]+$", description="Stored in upper case")


class CouponOut(CouponBase):
    model_config = CFG
    id: uuid.UUID
    code: str
    used_count: int
