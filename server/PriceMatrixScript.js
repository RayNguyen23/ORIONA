/**
 * Generates a high-fluctuation price matrix for Oriona Ghost Protocol
 * * @param {number} startPrice - Current price $/fragment
 * @param {number} targetPrice - Final goal $/fragment
 * @param {number} sessions - Total number of steps (e.g., 100)
 * @param {number} fluctuation - Volatility level (0 to 1.0, where 0.7 = 70%)
 * @returns {Array} JSON Price Matrix
 */
function generatePriceMatrix(startPrice, targetPrice, sessions, fluctuation) {
    const matrix = [];
    let current = startPrice;
    
    // Total distance to cover
    const totalDistance = targetPrice - startPrice;
    // Average progress needed per session
    const averageStep = totalDistance / sessions;

    for (let i = 0; i < sessions; i++) {
        // 1. Calculate the 'Drift' (Gravity pulling price to final target)
        const remainingSessions = sessions - i;
        const drift = (targetPrice - current) / remainingSessions;

        // 2. Calculate Random Noise based on fluctuation level
        // High fluctuation means bigger potential swings up OR down
        const maxSwing = current * (fluctuation * 0.15); // Scale swing to current price
        const noise = (Math.random() - 0.5) * 2 * maxSwing;

        // 3. New Target Price for this session
        // We force the final session to hit the exact targetPrice
        let nextPrice = (i === sessions - 1) 
            ? targetPrice 
            : current + drift + noise;

        // Ensure price never hits zero or negative
        if (nextPrice <= 0) nextPrice = current * 0.1;

        // 4. Randomize duration (5 to 30 minutes)
        const duration = Math.floor(Math.random() * 25) + 5;

        matrix.push({
            id: i,
            target_price: parseFloat(nextPrice.toFixed(4)),
            duration_minutes: duration
        });

        current = nextPrice;
    }

    return matrix;
}

// EXAMPLE USAGE:
// Start: $10, Target: $36, Sessions: 100, Fluctuation: 70%
const orionaMatrix = generatePriceMatrix(10, 36, 100, 0.7);
console.log(JSON.stringify(orionaMatrix, null, 2));