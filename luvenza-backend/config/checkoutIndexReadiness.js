const EXPECTED_INDEX_KEY = [
    ['customerId', 1],
    ['checkoutKey', 1]
];
const EXPECTED_INDEX_NAME = 'uniq_order_customer_checkout_key';

const isCheckoutIndexReady = indexes => indexes.some(index => {
    const key = Object.entries(index.key || {});
    const partial = index.partialFilterExpression || {};
    const partialCheckoutKey = partial.checkoutKey || {};
    const partialType = partialCheckoutKey.$type;
    return index.name === EXPECTED_INDEX_NAME
        && index.unique === true
        && index.sparse !== true
        && index.hidden !== true
        && index.expireAfterSeconds === undefined
        && index.collation === undefined
        && key.length === EXPECTED_INDEX_KEY.length
        && key.every(([field, direction], position) =>
            field === EXPECTED_INDEX_KEY[position][0]
            && direction === EXPECTED_INDEX_KEY[position][1]
        )
        && Object.keys(partial).length === 1
        && Object.keys(partialCheckoutKey).length === 1
        && (partialType === 'string' || partialType === 2);
});

const verifyCheckoutIndex = async collection => {
    if (!collection || typeof collection.listIndexes !== 'function') {
        const readinessError = new Error(
            'Checkout is disabled: required Order collection is unavailable.'
        );
        readinessError.code = 'CHECKOUT_INDEX_NOT_READY';
        throw readinessError;
    }
    let indexes;
    try {
        indexes = await collection.listIndexes().toArray();
    } catch (error) {
        if (error?.code !== 26 && error?.codeName !== 'NamespaceNotFound') throw error;
        const collectionName = collection?.collectionName || collection?.name || 'orders';
        const readinessError = new Error(
            `Checkout is disabled: required collection "${collectionName}" does not exist.`
        );
        readinessError.code = 'CHECKOUT_INDEX_NOT_READY';
        throw readinessError;
    }
    if (!isCheckoutIndexReady(indexes)) {
        const readinessError = new Error(
            'Checkout is disabled: required unique index on '
            + '(customerId, checkoutKey) with a string checkoutKey filter is missing.'
        );
        readinessError.code = 'CHECKOUT_INDEX_NOT_READY';
        throw readinessError;
    }
    return true;
};

module.exports = { isCheckoutIndexReady, verifyCheckoutIndex, EXPECTED_INDEX_NAME };
