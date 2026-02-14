function PredictionCard({ data }) {
  const directionColor =
    data.direction === "UP" ? "text-green-400" : "text-red-400";

  return (
    <div className="bg-gray-800 p-8 rounded-2xl shadow-xl w-[400px]">
      <h2 className="text-xl font-bold mb-4">
        {data.symbol} ({data.interval})
      </h2>

      <div className="space-y-2 text-gray-300">
        <p>
          Price: <span className="text-white">{data.price}</span>
        </p>
        <p>EMA: {data.ema}</p>
        <p>RSI: {data.rsi}</p>
      </div>

      <div className="mt-6">
        <h3 className={`text-2xl font-bold ${directionColor}`}>
          {data.direction}
        </h3>
        <p className="mt-2">
          Probability:{" "}
          <span className="font-semibold">{data.probability}%</span>
        </p>
      </div>
    </div>
  );
}

export default PredictionCard;
