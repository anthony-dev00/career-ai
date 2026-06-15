// ---------------------------------------------------------------------------
// BLS API v2 mock responses for testing
// ---------------------------------------------------------------------------

function makeSeries(seriesID: string, value: string, year = "2024") {
  return {
    seriesID,
    data: [
      {
        year,
        period: "A01",
        periodName: "Annual",
        value,
        footnotes: [{}],
      },
    ],
  };
}

// Software Developers (SOC 15-1252) — national OEWS wage data
export const MOCK_BLS_WAGE_RESPONSE = {
  status: "REQUEST_SUCCEEDED",
  responseTime: 150,
  message: [],
  Results: {
    series: [
      makeSeries("OEUM000000000000015125204", "132270"), // median
      makeSeries("OEUM000000000000015125207", "67000"), // 10th
      makeSeries("OEUM000000000000015125208", "91000"), // 25th
      makeSeries("OEUM000000000000015125209", "168000"), // 75th
      makeSeries("OEUM000000000000015125210", "200000"), // 90th
      makeSeries("OEUM000000000000015125202", "1847900"), // employment
    ],
  },
};

// EP growth data for SOC 15-1252
export const MOCK_BLS_GROWTH_RESPONSE = {
  status: "REQUEST_SUCCEEDED",
  responseTime: 120,
  message: [],
  Results: {
    series: [
      makeSeries("EUUM15125204", "17.0"), // growth percent
      makeSeries("EUUM15125208", "Bachelor's degree"), // education typical
    ],
  },
};

// Two occupations in a single batch response
export const MOCK_BLS_MULTI_WAGE_RESPONSE = {
  status: "REQUEST_SUCCEEDED",
  responseTime: 200,
  message: [],
  Results: {
    series: [
      // 15-1252 Software Developers
      makeSeries("OEUM000000000000015125204", "132270"),
      makeSeries("OEUM000000000000015125207", "67000"),
      makeSeries("OEUM000000000000015125208", "91000"),
      makeSeries("OEUM000000000000015125209", "168000"),
      makeSeries("OEUM000000000000015125210", "200000"),
      makeSeries("OEUM000000000000015125202", "1847900"),
      // 29-1141 Registered Nurses
      makeSeries("OEUM000000000000029114104", "86070"),
      makeSeries("OEUM000000000000029114107", "63720"),
      makeSeries("OEUM000000000000029114108", "72250"),
      makeSeries("OEUM000000000000029114109", "101130"),
      makeSeries("OEUM000000000000029114110", "129400"),
      makeSeries("OEUM000000000000029114102", "3175390"),
    ],
  },
};

// BLS logical error — HTTP 200 but request not processed
export const MOCK_BLS_ERROR_RESPONSE = {
  status: "REQUEST_NOT_PROCESSED",
  responseTime: 50,
  message: ["Invalid series ID format"],
  Results: {
    series: [],
  },
};

// Some series return no data (invalid or unavailable series IDs)
export const MOCK_BLS_INVALID_SERIES_RESPONSE = {
  status: "REQUEST_SUCCEEDED",
  responseTime: 100,
  message: [],
  Results: {
    series: [
      makeSeries("OEUM000000000000015125204", "132270"),
      { seriesID: "OEUM000000000000015125207", data: [] }, // no data
      { seriesID: "OEUM000000000000015125208", data: [] },
      makeSeries("OEUM000000000000015125209", "168000"),
      makeSeries("OEUM000000000000015125210", "200000"),
      makeSeries("OEUM000000000000015125202", "1847900"),
    ],
  },
};

// Values containing BLS special strings for unavailable data
export const MOCK_BLS_UNAVAILABLE_VALUES_RESPONSE = {
  status: "REQUEST_SUCCEEDED",
  responseTime: 100,
  message: [],
  Results: {
    series: [
      makeSeries("OEUM000000000000015125204", "132270"),
      makeSeries("OEUM000000000000015125207", "-"), // unavailable
      makeSeries("OEUM000000000000015125208", "#"), // above threshold
      makeSeries("OEUM000000000000015125209", "168000"),
      makeSeries("OEUM000000000000015125210", "200000"),
      makeSeries("OEUM000000000000015125202", "1847900"),
    ],
  },
};

// Rate limit response (daily limit exceeded)
export const MOCK_BLS_RATE_LIMIT_RESPONSE = {
  status: "REQUEST_NOT_PROCESSED",
  responseTime: 10,
  message: ["Daily threshold for requests has been reached for this key"],
  Results: {
    series: [],
  },
};

// Multi-year data — service should pick latest year
export const MOCK_BLS_MULTI_YEAR_RESPONSE = {
  status: "REQUEST_SUCCEEDED",
  responseTime: 150,
  message: [],
  Results: {
    series: [
      {
        seriesID: "OEUM000000000000015125204",
        data: [
          {
            year: "2024",
            period: "A01",
            periodName: "Annual",
            value: "132270",
            footnotes: [{}],
          },
          {
            year: "2023",
            period: "A01",
            periodName: "Annual",
            value: "127260",
            footnotes: [{}],
          },
        ],
      },
    ],
  },
};
