
const generateSequentialNumber = async ({ Model, field, prefix }) => {
    const today = new Date();
    // const datePart = today.toISOString().slice(0, 10).replace(/-/g, ""); // 20261202
    const datePart = today.toISOString().slice(2, 10).replace(/-/g, ""); // 261202
    const fullPrefix = `${prefix.toUpperCase()}-${datePart}-`;

    const filter = { [field]: { $regex: `^${fullPrefix}` } };

    const last = await Model.findOne(
        filter,
        { [field]: 1 },
        { sort: { [field]: -1 } }
    ).lean();

    let sequence = 1;
    if (last?.[field]) {
        const lastSeq = parseInt(last[field].split("-").pop(), 10);
        if (!isNaN(lastSeq)) sequence = lastSeq + 1;
    }

    return `${fullPrefix}${String(sequence).padStart(4, "0")}`;
};

module.exports = { generateSequentialNumber };