"""
Encoding chain engine for DOMinate.

Composes arbitrary sequences of encoders into a chain. The chain
applies encoders left-to-right on encode and right-to-left on decode,
producing layered encoding that defeats WAFs inspecting at a single
decode depth.

Usage:
    from hooklet_engine.encoders.chain import EncoderChain

    chain = EncoderChain()

    # Encode: base64 first, then hex-encode the result
    encoded = chain.encode_chain("<script>alert(1)</script>", ["base64", "hex"])

    # Decode: reverses the chain (hex first, then base64)
    decoded = chain.decode_chain(encoded, ["base64", "hex"])

    # List available encoders
    chain.get_all_encoders()
"""

from __future__ import annotations

import importlib
import pkgutil
from pathlib import Path
from types import ModuleType
from typing import Any


class EncoderChain:
    """Registry and chain executor for payload encoders.

    Discovers encoder modules automatically from the encoders package
    directory, or encoders can be registered manually.
    """

    def __init__(self, auto_discover: bool = True) -> None:
        """Initialize the encoder chain.

        Args:
            auto_discover: If True (default), automatically discover and
                register all encoder modules in the encoders package.
        """
        self._registry: dict[str, ModuleType] = {}
        if auto_discover:
            self._discover_encoders()

    def _discover_encoders(self) -> None:
        """Discover and register encoder modules from the package directory.

        Scans the encoders package for modules that expose ENCODER_NAME,
        encode(), and decode(). Skips chain.py and __init__.py.
        """
        package_dir = Path(__file__).parent
        skip = {"chain", "__init__"}

        for info in pkgutil.iter_modules([str(package_dir)]):
            if info.name in skip:
                continue
            try:
                module = importlib.import_module(
                    f".{info.name}",
                    package="hooklet_engine.encoders",
                )
                self._try_register_module(module)
            except Exception:
                # Skip modules that fail to import
                continue

    def _try_register_module(self, module: ModuleType) -> None:
        """Register a module if it has the required interface.

        Args:
            module: The module to inspect and potentially register.
        """
        name = getattr(module, "ENCODER_NAME", None)
        has_encode = callable(getattr(module, "encode", None))
        has_decode = callable(getattr(module, "decode", None))

        if name and has_encode and has_decode:
            self._registry[name] = module

    def register(self, name: str, module: ModuleType) -> None:
        """Manually register an encoder module.

        Args:
            name: The name to register the encoder under.
            module: A module with encode(str) -> str and decode(str) -> str.

        Raises:
            ValueError: If the module lacks encode/decode callables.
        """
        if not callable(getattr(module, "encode", None)):
            raise ValueError(
                f"Encoder module {name!r} must have a callable encode()"
            )
        if not callable(getattr(module, "decode", None)):
            raise ValueError(
                f"Encoder module {name!r} must have a callable decode()"
            )
        self._registry[name] = module

    def unregister(self, name: str) -> None:
        """Remove an encoder from the registry.

        Args:
            name: The encoder name to remove.

        Raises:
            ValueError: If the encoder is not registered.
        """
        if name not in self._registry:
            raise ValueError(f"Unknown encoder: {name!r}")
        del self._registry[name]

    def get_encoder(self, name: str) -> ModuleType:
        """Retrieve a registered encoder module by name.

        Args:
            name: The encoder name.

        Returns:
            The encoder module.

        Raises:
            ValueError: If the encoder is not registered.
        """
        if name not in self._registry:
            available = ", ".join(sorted(self._registry.keys()))
            raise ValueError(
                f"Unknown encoder: {name!r}. "
                f"Available encoders: {available or '(none)'}"
            )
        return self._registry[name]

    def get_all_encoders(self) -> dict[str, str]:
        """List all registered encoders with their descriptions.

        Returns:
            Dict mapping encoder name to its description string.
        """
        return {
            name: getattr(mod, "DESCRIPTION", "(no description)")
            for name, mod in sorted(self._registry.items())
        }

    def encode_chain(
        self,
        data: str,
        chain_list: list[str],
        **kwargs: dict[str, Any],
    ) -> str:
        """Apply a chain of encoders in sequence (left to right).

        Args:
            data: The plaintext input to encode.
            chain_list: Ordered list of encoder names to apply.
                Example: ["base64", "hex"] encodes to base64, then
                hex-encodes the base64 string.
            **kwargs: Per-encoder keyword arguments, keyed by encoder
                name. Example: url={"double": True}.

        Returns:
            The fully encoded string.

        Raises:
            ValueError: If any encoder name in the chain is unknown.
            TypeError: If data is not a string.
        """
        if not isinstance(data, str):
            raise TypeError(f"Expected str for data, got {type(data).__name__}")
        if not chain_list:
            return data

        # Validate entire chain before starting
        for name in chain_list:
            self.get_encoder(name)

        result = data
        for name in chain_list:
            encoder = self._registry[name]
            encoder_kwargs = kwargs.get(name, {})
            if isinstance(encoder_kwargs, dict):
                result = encoder.encode(result, **encoder_kwargs)
            else:
                result = encoder.encode(result)

        return result

    def decode_chain(
        self,
        data: str,
        chain_list: list[str],
        **kwargs: dict[str, Any],
    ) -> str:
        """Apply a chain of decoders in reverse order (right to left).

        The chain_list should be the same list used for encoding.
        Decoding reverses the order: the last encoder applied is the
        first one decoded.

        Args:
            data: The encoded input to decode.
            chain_list: Ordered list of encoder names (same as encode).
            **kwargs: Per-encoder keyword arguments, keyed by encoder
                name.

        Returns:
            The decoded plaintext string.

        Raises:
            ValueError: If any encoder name in the chain is unknown,
                or if decoding fails at any step.
            TypeError: If data is not a string.
        """
        if not isinstance(data, str):
            raise TypeError(f"Expected str for data, got {type(data).__name__}")
        if not chain_list:
            return data

        # Validate entire chain before starting
        for name in chain_list:
            self.get_encoder(name)

        result = data
        for name in reversed(chain_list):
            encoder = self._registry[name]
            encoder_kwargs = kwargs.get(name, {})
            if isinstance(encoder_kwargs, dict):
                result = encoder.decode(result, **encoder_kwargs)
            else:
                result = encoder.decode(result)

        return result


# Module-level convenience instance and functions.
# These use auto-discovery so they work out of the box.

_default_chain: EncoderChain | None = None


def _get_default() -> EncoderChain:
    """Get or create the default singleton EncoderChain."""
    global _default_chain
    if _default_chain is None:
        _default_chain = EncoderChain()
    return _default_chain


def encode_chain(data: str, chain_list: list[str], **kwargs: Any) -> str:
    """Convenience function: encode data through a chain of encoders.

    Args:
        data: Plaintext to encode.
        chain_list: Ordered list of encoder names.
        **kwargs: Per-encoder keyword arguments.

    Returns:
        Encoded string.
    """
    return _get_default().encode_chain(data, chain_list, **kwargs)


def decode_chain(data: str, chain_list: list[str], **kwargs: Any) -> str:
    """Convenience function: decode data through a chain of encoders.

    Args:
        data: Encoded string to decode.
        chain_list: Ordered list of encoder names (same order as encode).
        **kwargs: Per-encoder keyword arguments.

    Returns:
        Decoded plaintext.
    """
    return _get_default().decode_chain(data, chain_list, **kwargs)


def get_all_encoders() -> dict[str, str]:
    """Convenience function: list all available encoders.

    Returns:
        Dict mapping encoder name to description.
    """
    return _get_default().get_all_encoders()
