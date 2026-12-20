"""Owned draft declaration metadata; tax inputs will be added separately."""
from datetime import datetime

from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import relationship

from app.database import Base


class TaxDeclaration(Base):
    __tablename__ = "tax_declarations"
    __table_args__ = (
        CheckConstraint("status = 'draft'", name="ck_tax_declarations_status"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    country = Column(String(2), nullable=False)
    tax_year = Column(Integer, nullable=False)
    form_code = Column(String(20), nullable=False)
    pack_version = Column(String(50), nullable=False)
    currency = Column(String(3), nullable=False)
    household_profile = Column(JSON, nullable=True)
    title = Column(String(200), nullable=False)
    status = Column(String(20), nullable=False, default="draft", server_default="draft")
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="tax_declarations")
