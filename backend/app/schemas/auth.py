import re

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def normalize_mobile(value: str) -> str:
    """Drop spacing and punctuation so one number is always stored the same way."""
    return re.sub(r"[\s\-()]", "", value)


class SignupRequest(BaseModel):
    full_name: str = Field(max_length=100)
    email: EmailStr
    mobile: str
    password: str = Field(min_length=8, max_length=128)

    @field_validator("full_name")
    @classmethod
    def check_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if len(value) < 2:
            raise ValueError("Enter your full name")
        return value

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, value: str) -> str:
        return value.lower()

    @field_validator("mobile")
    @classmethod
    def check_mobile(cls, value: str) -> str:
        value = normalize_mobile(value)
        if not re.fullmatch(r"\+?[0-9]{10,15}", value):
            raise ValueError("Enter a mobile number with 10 to 15 digits")
        return value


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=1, max_length=254, description="Email or mobile number")
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    mobile: str
