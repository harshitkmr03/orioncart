/**
 * @typedef {Object} UserDto
 * @property {number} id
 * @property {string} username
 * @property {string} [email]
 * @property {string} role
 * @property {string} [address]
 */

/**
 * @typedef {Object} AuthResponse
 * @property {string} token
 * @property {UserDto} user
 */

/**
 * @typedef {Object} ShopDto
 * @property {number} id
 * @property {string} name
 * @property {string} [category]
 * @property {string} [description]
 * @property {string} [address]
 * @property {number} [latitude]
 * @property {number} [longitude]
 * @property {number} [rating]
 * @property {boolean} [verified]
 * @property {string} [imageUrl]
 */

/**
 * @typedef {Object} ProductDto
 * @property {number} id
 * @property {string} name
 * @property {string} [description]
 * @property {string} [category]
 * @property {string} [sku]
 * @property {number} price
 * @property {number|null} [mrp]
 * @property {string} [unitLabel]
 * @property {number} stockQuantity
 * @property {number} [lowStockThreshold]
 * @property {string} [imageUrl]
 * @property {number} [rating]
 * @property {number} [reviewCount]
 * @property {ShopDto} [shop]
 */

/**
 * @template T
 * @typedef {Object} PaginatedResult
 * @property {T[]} items
 * @property {number} totalCount
 * @property {number} totalPages
 * @property {number} page
 * @property {number} size
 */

/**
 * @typedef {Object} OrderItemDto
 * @property {number} [id]
 * @property {number} productId
 * @property {string} [productName]
 * @property {number} [shopId]
 * @property {string} [shopName]
 * @property {number} quantity
 * @property {number} price
 */

/**
 * @typedef {Object} OrderDto
 * @property {number} id
 * @property {string} status
 * @property {string} [paymentStatus]
 * @property {string} [paymentMethod]
 * @property {string} [fulfillmentType]
 * @property {number} totalAmount
 * @property {number} [subtotalAmount]
 * @property {number} [discountAmount]
 * @property {string} [createdAt]
 * @property {OrderItemDto[]} items
 */

/**
 * @typedef {Object} CartResponse
 * @property {number|null} cartId
 * @property {Array<Object>} items
 * @property {number} totalItems
 * @property {number} subtotal
 */

/**
 * @typedef {Object} DisputeDto
 * @property {number} id
 * @property {number} orderId
 * @property {number} [shopId]
 * @property {string} reason
 * @property {string} status
 * @property {string} [description]
 * @property {string} [sellerResponse]
 * @property {string} [adminResolution]
 */

/**
 * @typedef {Object} ReviewDto
 * @property {number} id
 * @property {number} shopId
 * @property {number} orderId
 * @property {number} rating
 * @property {string} [comment]
 */

/**
 * @typedef {Object} AddressDto
 * @property {number} id
 * @property {string} label
 * @property {string} line1
 * @property {string} [line2]
 * @property {string} city
 * @property {string} [state]
 * @property {string} postalCode
 * @property {boolean} isDefault
 */

export {};
